import { Column, Entity, PrimaryGeneratedColumn } from "typeorm";

@Entity()
export class CustomizationCategoryConfig {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'varchar', length: 255, nullable: false})
    field_type: string;

    @Column({ type: 'int', nullable: false})
    minimum: number;

    @Column({ type: 'int', nullable: false})
    maximum: number;

    @Column({ type: 'int', nullable: false})
    sequence: number;
    

    
}