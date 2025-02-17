import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

@Entity()
export class Day {

    @PrimaryGeneratedColumn()
    id: number

    @Column({type: 'varchar', length: 255, nullable: false})
    name: string
}
