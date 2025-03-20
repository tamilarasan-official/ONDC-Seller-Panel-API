import { Column, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Entity()
export class Location {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'varchar', length: 6, nullable: false })
    @Index()
    pincode: string;

    @Column({ type: 'varchar', length: 255, nullable: false })
    @Index()
    city: string;

    @Column({ type: 'varchar', length: 255, nullable: false })
    @Index()
    state: string;

    @Column({ type: 'varchar', length: 10, nullable: false, name: 'std_code' })
    @Index()
    stdCode: string;


}
