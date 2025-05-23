import { Entity, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { User } from './user.entity';
import { Store } from 'src/stores/entities/store.entity';

@Entity()
export class UserStore {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => User, (user) => user.stores, {
    onDelete: 'CASCADE',
  })
  user: User;

  @ManyToOne(() => Store, {
    onDelete: 'CASCADE',
  })
  store: Store;
}
