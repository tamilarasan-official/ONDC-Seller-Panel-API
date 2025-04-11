import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

@Entity()
export class OrderCancelReason {

    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'varchar', length: 11, nullable: false })
    code: string;

    @Column({ type: 'varchar', length: 510, nullable: false })
    reason: string;

    @Column({ type: 'boolean', default: false })
    is_rto: boolean;

    @Column({ type: 'boolean', default: false })
    is_part_cancel: boolean;

    @Column({ type: 'varchar', length: 255, nullable: true })
    cancelled_by: string;
}

