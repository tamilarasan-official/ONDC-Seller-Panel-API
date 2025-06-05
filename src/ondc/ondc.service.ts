import { Injectable, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Store } from 'src/stores/entities/store.entity';
import { Repository } from 'typeorm';
import { StoreSearchDto } from './dto/store.dto';
import { DAYS, DELIVERY_TYPES, DELIVERY_CHARGE_TYPES } from 'src/config/constants';

@Injectable()
export class OndcService {
  constructor(
    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
  ) {}

  async fetchStores(storeSearchDto: StoreSearchDto) {
    const { city, id, pincode, domain, partner_code } = storeSearchDto;

    if (!domain) {
      throw new BadRequestException('Domain is required');
    }

    if (!city && !id) {
      throw new BadRequestException('Either city or id is required');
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
      .leftJoinAndSelect('config.pincodes', 'pincodes')
      .leftJoinAndSelect('store.bankDetail', 'bankDetail')
      .leftJoinAndSelect('store.kycDocument', 'kycDocument')
      .leftJoinAndSelect('store.timing', 'timing')
      .leftJoinAndSelect('store.availableDays', 'availableDays')
      .leftJoinAndSelect('store.holidays', 'holidays')
      .leftJoinAndSelect('store.deliveryType', 'deliveryType')
      .leftJoinAndSelect('deliveryType.deliveryCharges', 'deliveryCharges')
      .leftJoinAndSelect('store.products', 'products')
      .leftJoinAndSelect('products.category', 'product_category')
      .leftJoinAndSelect('products.images', 'product_images')
      .leftJoinAndSelect('products.tags', 'product_tags')
      .leftJoinAndSelect('products.manufacturer', 'product_manufacturer')
      .leftJoinAndSelect('products.variants', 'product_variants')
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
      .leftJoinAndSelect('products.customizations', 'product_customizations')
      .leftJoinAndSelect(
        'product_customizations.customizationCategory',
        'customization_category',
      )
      .leftJoinAndSelect(
        'product_customizations.addons',
        'product_customization_addons',
      )
      .leftJoinAndSelect(
        'product_customization_addons.customizationCategory',
        'product_customization_addon_customization_category',
      )

      .where('category.name = :domain', { domain })
      .andWhere('store.status = :status', { status: 'active' })
      .andWhere('config.is_ondc_enabled = :ondc_enabled', {
        ondc_enabled: true,
      })
      .andWhere('store.organization_code = :partner_code', { partner_code })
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

    const stores = await query.getMany();

    return stores.map(store => ({
      ...store,
      availableDays: store.availableDays?.map(day => ({
        ...day,
        dayName: DAYS.find(d => d.id === day.day)?.name
      })),
      config: store.config && {
        ...store.config,
        delivery_type: DELIVERY_TYPES.find(type => type.id === store.config.delivery_type)?.name as unknown as number
      },
      deliveryType: store.deliveryType && {
        ...store.deliveryType,
        delivery_charge_type: DELIVERY_CHARGE_TYPES.find(type => type.id === store.deliveryType.delivery_charge_type_id)?.name as unknown as number
      }
    }));
  }
}
