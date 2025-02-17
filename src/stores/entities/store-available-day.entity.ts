import { Day } from "src/days/entities/day.entity";
import { Entity, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { Store } from "./store.entity";

@Entity()
export class StoreAvailableDay {

    @PrimaryGeneratedColumn()
    id: number

    @ManyToOne(() => Store, (store) => store.availableDays, { onDelete: 'CASCADE'})
    store: Store;

    @ManyToOne(() => Day, { onDelete: 'CASCADE' })
    day: Day;
}