import { Column, Entity, OneToOne, PrimaryGeneratedColumn } from "typeorm";
import { Store } from "./store.entity";

@Entity()

export class StorePaymentMethod {

    @PrimaryGeneratedColumn()
    id: number

    @Column({ type: 'boolean', default: true})
    cod: boolean

    @Column({ type: 'boolean', default: true})
    online: boolean

    @OneToOne(() => Store, (store) => store.paymentMethod, { onDelete: 'CASCADE'})
    store: Store;
}