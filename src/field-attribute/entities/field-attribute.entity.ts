import { Category } from 'src/category/entities/category.entity';
import { Column, Entity, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';

@Entity()
export class FieldAttribute {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'varchar', length: 50, nullable: false })
    name: string;

    @Column({ type: 'varchar', length: 50, nullable: false })
    display_name: string;

    @Column({ type: 'integer', nullable: false })
    type: number;

    @Column({ type: 'json', nullable: false })
    options: Record<string, any>;

    @Column({ type: 'boolean', nullable: false, default: true })
    required: boolean;

    @Column({ type: 'boolean', nullable: false, default: true })
    status: boolean;

    @ManyToOne(() => Category, category => category.fieldAttributes, { onDelete: 'CASCADE' })
    category: Category;
}
