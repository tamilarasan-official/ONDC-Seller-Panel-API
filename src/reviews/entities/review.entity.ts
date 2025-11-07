import { IsString } from 'class-validator';
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export type ReviewStatus = 'visible' | 'hidden' | 'flagged';

@Entity({ name: 'reviews' })
@Index(['user_phone'])
export class Review {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'varchar', length: 36, nullable: true })
    order_id?: string; // UUID or string as used in your system

    @Column({ type: 'int', nullable: true })
    store_id?: number;

    @Column({ type: 'jsonb', nullable: true })
    food_quality?: Array<{
        product_id: number;
        rating: number;
        review: string;
        media_urls?: string[]; // or jsonb if using Postgres
    }>;

    @Column({ type: 'varchar', length: 20 })
    @IsString()
    user_phone: string;

    @Column({ type: 'int', width: 1 })
    rating: number; // 1..5

    @Column({ type: 'varchar', length: 255, nullable: true })
    title?: string;

    @Column({ type: 'text', nullable: true })
    comments?: string;

    @Column({ type: 'enum', enum: ['visible', 'hidden', 'flagged'], default: 'visible' })
    status: ReviewStatus;

    @Column({ type: 'jsonb', nullable: true })
    aspects?: Record<string, number>; // e.g. { packaging:4, taste:2 }

    @CreateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
    created_at: Date;

    @UpdateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
    updated_at: Date;
}
