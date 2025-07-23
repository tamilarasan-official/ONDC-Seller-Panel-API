import { Column, Entity, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { StoreDeliveryChargeType } from "./store-delivery-charge-type.entity";

@Entity()
export class StoreDeliveryCharge {
 
    @PrimaryGeneratedColumn()
    id: number;

    @ManyToOne(() => StoreDeliveryChargeType, (storeDeliveryChargeType) => storeDeliveryChargeType.deliveryCharges, {
        onDelete: 'CASCADE',
    })
    deliveryChargeType: StoreDeliveryChargeType;

    @Column({ type: 'decimal', nullable: true, precision: 10, scale: 2 })
    amount: number;

    @Column({ type: 'varchar', nullable: true, length: 255 })
    state: string;

    @Column({ type: 'varchar', nullable: true, length: 255 })
    city: string;

    @Column({ type: 'integer', nullable: true })
    minimum: number;

    @Column({ type: 'integer', nullable: true })
    maximum: number;

}