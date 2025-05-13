import { Column, Entity, JoinColumn, OneToOne, PrimaryGeneratedColumn } from 'typeorm';
import { CustomizationCategory } from './customization-category.entity';

@Entity()
export class CustomizationCategoryConfig {
  @PrimaryGeneratedColumn()
  id: number;

  @OneToOne(() => CustomizationCategory, category => category.config, {
    onDelete: 'CASCADE',
    onUpdate: 'CASCADE',
  })
  @JoinColumn({ name: 'customization_category_id' })
  customization_category: CustomizationCategory;

  @Column({ type: 'varchar', length: 255, nullable: false })
  field_type: string;

  @Column({ type: 'int', nullable: false })
  minimum: number;

  @Column({ type: 'int', nullable: false })
  maximum: number;

  @Column({ type: 'int', nullable: false })
  sequence: number;
}
