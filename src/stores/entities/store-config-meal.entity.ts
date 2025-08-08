import { Entity, PrimaryGeneratedColumn, Column, ManyToOne } from 'typeorm';
import { StoreConfig } from './store-config.entity';

export enum MealType {
    BREAKFAST = 'Breakfast',
    LUNCH = 'Lunch',
    SNACK = 'Snack',
    DINNER = 'Dinner',
}

@Entity()
export class StoreConfigMeal {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'enum', enum: MealType })
    meal_type: MealType;

    @Column({ type: 'boolean', default: false })
    is_available: boolean;

    @Column({ type: 'time', nullable: true })
    start_time: string;

    @Column({ type: 'time', nullable: true })
    end_time: string;

    @ManyToOne(() => StoreConfig, (config) => config.meal_type, {
        onDelete: 'CASCADE',
    })
    config: StoreConfig;
}
