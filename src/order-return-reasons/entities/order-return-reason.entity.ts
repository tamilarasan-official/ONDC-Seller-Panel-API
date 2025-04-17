import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity()
export class OrderReturnReason {
  
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 11, nullable: false })
  code: string;

  @Column({ type: 'varchar', length: 510, nullable: false })
  reason: string;
}
