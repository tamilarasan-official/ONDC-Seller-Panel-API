import { Column, Entity, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { Store } from "./store.entity";

@Entity()

export class StoreHoliday {

    @PrimaryGeneratedColumn()
    id: number

    @Column({ type: 'date', nullable: false})
    date: Date

    @ManyToOne(() => Store, (store) => store.holidays, { onDelete: 'CASCADE'})
    store: Store;
}