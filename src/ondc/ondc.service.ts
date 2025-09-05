import {
  Injectable,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { Brackets, In, Repository } from 'typeorm';
import { ProductSearchDto, StoreSearchDto } from './dto/search.dto';
import {
  DAYS,
  DELIVERY_TYPES,
  DELIVERY_CHARGE_TYPE,
  DELIVERY_CHARGE_ACQUIRED_BY,
  DELIVERY_CHARGE_TYPES,
} from 'src/config/constants';
import { Product } from 'src/products/entities/product.entity';
import { DeliveryChargesDto } from './dto/delivery.charges.dto';
import { postToLogistics } from 'src/shared/utils/util';
import { ResponseDto } from 'src/shared/response.dto';

@Injectable()
export class OndcService {
  constructor(
    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,

    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
  ) {}

  async fetchStores(storeSearchDto: StoreSearchDto) {
    const { city, id, pincode, domain, partner_code, last_updated_at } =
      storeSearchDto;

    if (!id && !domain) {
      throw new BadRequestException('Domain is required');
    }

    if (!last_updated_at) {
      if (!city && !id) {
        throw new BadRequestException('Either city or id is required');
      }
    }

    if (pincode && (!city || city.length === 0)) {
      throw new BadRequestException(
        'City is required when searching with pincode',
      );
    }

    const query = this.storeRepository
      .createQueryBuilder('store')
      .leftJoinAndSelect('store.address', 'address')
      .leftJoinAndSelect('store.category', 'category')
      .leftJoinAndSelect('store.config', 'config')
      .leftJoinAndSelect('config.zones', 'zones')
      .leftJoinAndSelect('zones.cities', 'cities')
      .leftJoinAndSelect('config.pincodes', 'pincodes')
      .leftJoinAndSelect('store.bankDetail', 'bankDetail')
      .leftJoinAndSelect('store.kycDocument', 'kycDocument')
      .leftJoinAndSelect('store.timing', 'timing')
      .leftJoinAndSelect('store.availableDays', 'availableDays')
      .leftJoinAndSelect('store.holidays', 'holidays')
      .leftJoinAndSelect('store.deliveryType', 'deliveryType')
      .leftJoinAndSelect('store.paymentMethod', 'paymentMethod')
      .leftJoinAndSelect('deliveryType.deliveryCharges', 'deliveryCharges')

      .where('store.status = :status', { status: 'active' })
      .andWhere('config.is_ondc_enabled = :ondc_enabled', {
        ondc_enabled: true,
      })

      .andWhere((qb) => {
        const subQuery = qb
          .subQuery()
          .select('COUNT(p.id)')
          .from('product', 'p')
          .where('p.storeId = store.id')
          .andWhere('p.status = :productStatus')
          .getQuery();
        return `${subQuery} > 0`;
      })
      .setParameter('productStatus', true);

    if (domain) {
      query.andWhere('category.name = :domain', { domain });
    }

    if (partner_code) {
      query.andWhere('store.organization_code = :partner_code', {
        partner_code,
      });
    }

    if (city && city.length > 0) {
      if (pincode) {
        query.andWhere(
          'address.pincode = :pincode AND address.city IN (:...cities)',
          { pincode, cities: city },
        );
      } else {
        query.andWhere('address.city IN (:...cities)', { cities: city });
      }
    } else if (id && id.length > 0) {
      query.andWhere('store.id IN (:...ids)', { ids: id });
    }

    if (last_updated_at) {
      query.andWhere('store.updated_at > :last_updated_at', {
        last_updated_at,
      });
    }

    const stores = await query.getMany();

    return stores.map((store) => ({
      ...store,
      config: store.config && {
        ...store.config,
        delivery_type: DELIVERY_TYPES.find(
          (type) => type.id === store.config.delivery_type,
        )?.name as unknown as number,
        delivery_charge_type: DELIVERY_CHARGE_TYPE.find(
          (type) => type.id === store.config.delivery_charge_type,
        )?.name as unknown as number,
        delivery_charges_acquired_by: DELIVERY_CHARGE_ACQUIRED_BY.find(
          (type) => type.id === store.config.delivery_charges_acquired_by,
        )?.name as unknown as number,
        zones: store.config.zones && store.config.zones.map(zone => ({
          ...zone,
          cities: zone.cities && zone.cities.map(city => ({
            id: city.id,
            name: city.name,
            pincodes: city.pincodes,
            charge_mode: city.charge_mode,
            fixed_charge: city.fixed_charge
          }))
        }))
      },
      deliveryType: store.deliveryType && {
        ...store.deliveryType,
        delivery_charge_type: DELIVERY_CHARGE_TYPES.find(
          (type) => type.id === store.deliveryType.delivery_charge_type_id,
        )?.name as unknown as number,
      },
    }));
  }

  async fetchProducts(productSearchDto: ProductSearchDto) {
    const { store_id, last_updated_at, product_ids } = productSearchDto;

    if (!store_id) {
      throw new BadRequestException('Store ID is required');
    }

    const query = this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.tags', 'tags')
      .leftJoinAndSelect('product.category', 'product_category')
      .leftJoinAndSelect('product_category.category', 'parent_category')
      .leftJoinAndSelect('product.images', 'product_images')
      .leftJoinAndSelect('product.tags', 'product_tags')
      .leftJoinAndSelect('product.variants', 'product_variants')
      .leftJoinAndSelect(
        'product_variants.combinations',
        'product_variant_combinations',
      )
      .leftJoinAndSelect(
        'product_variant_combinations.variant',
        'product_variant_combinations_variant',
      )
      .leftJoinAndSelect(
        'product_variant_combinations.attribute',
        'product_variant_combinations_attribute',
      )
      .leftJoinAndSelect(
        'product.customization_categories',
        'customization_categories',
      )
      .leftJoinAndSelect(
        'customization_categories.addons',
        'customization_category_addons',
        'customization_category_addons.is_deleted = false',
      )
      .leftJoinAndSelect(
        'customization_category_addons.addon',
        'customization_addon_product',
      )
      .leftJoinAndSelect(
        'customization_categories.config',
        'customization_category_config',
      )
      .where('product.storeId = :store_id', { store_id })
      .andWhere('product.status = :status', { status: true });

    if (product_ids && product_ids.length > 0) {
      query.andWhere(
        new Brackets((qb) => {
          qb.where('product.fid IN (:...product_ids)', { product_ids }).orWhere(
            'product_variants.fid IN (:...product_ids)',
            { product_ids },
          );
        }),
      );
    }

    if (last_updated_at) {
      query.andWhere('product.updated_at > :last_updated_at', {
        last_updated_at,
      });
    }

    const products = await query.getMany();

    return products.map((product) => {
      product.category = {
        id: product.category.id,
        name: product.category.name,
        description: product.category.description,
        icon: product.category.icon,
        parent: product.category.category,
      } as any;

      if (product.variants) {
        product.variants = product.variants.map((variant) => {
          if (variant.combinations && variant.combinations.length > 0) {
            const sortedCombinations = [...variant.combinations].sort((a, b) =>
              a.attribute.name.localeCompare(b.attribute.name),
            );

            const variantValues = sortedCombinations.map(
              (combo) => combo.variant.name,
            );
            variant['formatted_name'] =
              `${product.name} - ${variantValues.join(' ')}`;
          }
          return variant;
        });
      }
      if (
        product.customization_categories &&
        product.customization_categories.length > 0
      ) {
        product.customization_categories = product.customization_categories.map(
          (category) => {
            return {
              ...category,
              addons: category.addons
                ? category.addons.map((addon) => ({
                    ...addon.addon,
                    fid: addon.fid,
                    is_default: addon.is_default,
                    is_deleted: addon.is_deleted,
                  }))
                : [],
              config: category.config,
            };
          },
        ) as any;
      }

      // Remove product.addons from result - addons are only in customization_categories
      const { addons, ...productWithoutAddons } = product ?? {};
      return productWithoutAddons;
    });
  }

  async fetchDeliveryCharges(deliveryChargesDto: DeliveryChargesDto) {
    const { store_id, order_amount, delivery_address } = deliveryChargesDto;

    if (!store_id) {
      throw new BadRequestException('Store ID is required');
    }

    if (!order_amount || order_amount <= 0) {
      throw new BadRequestException('Order amount must be greater than zero');
    }

    if (!delivery_address || !delivery_address.pin_code) {
      throw new BadRequestException(
        'Delivery address with pin code is required',
      );
    }

    // TODO: Implement in future, to check the area is serviceable or not based on delivery type
    const query = this.storeRepository
      .createQueryBuilder('store')
      .leftJoinAndSelect('store.address', 'address')
      // .leftJoinAndSelect('store.config', 'config')
      .where('store.id = :store_id', { store_id });

    const store = await query.getOne();

    if (!store) {
      throw new NotFoundException('Store not found');
    }

    if (store.status !== 'active') {
      throw new BadRequestException('Store is not active');
    }

    const pickupPincode = store.address.pincode;
    const dropPincode = delivery_address.pin_code;

    const params = {
      shippingDirection: 'FORWARD',
      pickupPincode,
      dropPincode,
      length: 0,
      width: 0,
      height: 0,
      weight: 1000, // default 1000 grams
      paymentType: 'Prepaid',
      invoiceAmount: order_amount,
    };

    const response = await postToLogistics(
      'goswift/shipments/calculate-rate',
      params,
      false,
    );

    if (!response || response.success == false || !response.data) {
      throw new BadRequestException(
        'Failed to fetch delivery charges from logistics',
      );
    }

    const deliveryCharge = response?.data?.total || 0;

    return ResponseDto.successResponse(
      'Delivery charges fetched successfully',
      {
        amount: deliveryCharge,
      },
    );
  }
}
