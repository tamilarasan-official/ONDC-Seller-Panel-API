import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity({ name: 'review_replies' })
@Index(['review_id'])
export class ReviewReply {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'enum', enum: ['store', 'item'] })
    review_type: 'store' | 'item';

    @Column({ type: 'int' })
    review_id: number;

    @Column({ type: 'text' })
    reply_text: string;

    @Column({ type: 'varchar', length: 20 })
    reply_user_phone: string;

    @CreateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
    created_at: Date;

    @UpdateDateColumn({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
    updated_at: Date;
}
