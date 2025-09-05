import { Injectable } from '@nestjs/common';
import { Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { ProductInventory } from '../products/entities/product-inventory.entity';

@Injectable()
export class StockService {
  constructor(
    @InjectRepository(ProductInventory)
    private readonly productInventoryRepository: Repository<ProductInventory>,
  ) {}

  async stockCheck(
    quantity: number,
    productId?: number,
    combinationId?: number,
    customizationId?: number,
  ): Promise<number> {
    const query = this.productInventoryRepository
      .createQueryBuilder('inventory')
      .leftJoinAndSelect('inventory.product', 'product')
      .leftJoinAndSelect('inventory.combination', 'combination')
      .leftJoinAndSelect('inventory.customization', 'customization');

    const whereConditions: string[] = [];
    const params: Record<string, any> = {};

    if (productId) {
      whereConditions.push('product.id = :productId');
      params.productId = productId;
    }
    if (combinationId) {
      whereConditions.push('combination.id = :combinationId');
      params.combinationId = combinationId;
    }
    if (customizationId) {
      whereConditions.push('customization.id = :customizationId');
      params.customizationId = customizationId;
    }

    if (whereConditions.length === 0) {
      throw new Error(
        'At least one identifier (productId, combinationId, or customizationId) must be provided.',
      );
    }

    query.where(whereConditions.join(' AND '), params);

    const inventory = await query.getOne();

    if (!inventory) {
      return 0;
    }

    inventory.quantity -= quantity;

    return inventory.quantity;
  }
}
