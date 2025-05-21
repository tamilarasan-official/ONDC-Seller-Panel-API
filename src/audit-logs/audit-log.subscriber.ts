import { EventSubscriber, EntitySubscriberInterface, InsertEvent, UpdateEvent, DataSource } from 'typeorm';
import { Order } from 'src/orders/entities/order.entity';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { AuditLog } from './entities/audit-log.entity';

@EventSubscriber()
export class AuditLogSubscriber implements EntitySubscriberInterface<any> {
    constructor(dataSource: DataSource) {
        dataSource.subscribers.push(this);
    }

    listenTo() {
        return Object;
    }

    async afterInsert(event: InsertEvent<any>) {
        if (event.metadata.target === Order) {
            if (!event.entity || !event.entity.id) return;
            const existing = await event.manager.findOne(AuditLog, {
                where: { order: { id: event.entity.id }, type: 'order' }
            });
            if (existing) return;
            const order = event.entity as Order;
            const audit = new AuditLog();
            audit.type = 'order';
            audit.order = order;
            audit.store = order.store;
            audit.status = order.status;
            await event.manager.save(AuditLog, audit);
        }

        if (event.metadata.target === Invoice) {
            const invoice = event.entity as Invoice;
            let order = invoice.order;
            let store = order?.store;
            if (!order || !store) {
                const loadedInvoice = await event.manager.findOne(Invoice, {
                    where: { id: invoice.id },
                    relations: ['order', 'order.store'],
                });
                if (!loadedInvoice || !loadedInvoice.order || !loadedInvoice.order.store) return;
                order = loadedInvoice.order;
                store = loadedInvoice.order.store;
            }

            const audit = new AuditLog();
            audit.type = 'invoice';
            audit.order = order;
            audit.store = store;
            audit.status = invoice.status;
            audit.invoice = invoice
            await event.manager.save(AuditLog, audit);
        }
    }

    async afterUpdate(event: UpdateEvent<any>) {
        if (event.metadata.target === Order && event.entity) {
            const prevStatus = event.databaseEntity?.status;
            const newStatus = event.entity.status;
            if (prevStatus !== newStatus) {
                let order = event.entity as Order;
                let store = order.store;
                if (!store) {
                    const loadedOrder = await event.manager.findOne(Order, {
                        where: { id: order.id },
                        relations: ['store'],
                    });
                    if (!loadedOrder || !loadedOrder.store) return;
                    order = loadedOrder;
                    store = loadedOrder.store;
                }
                const audit = new AuditLog();
                audit.type = 'order';
                audit.order = order;
                audit.store = store;
                audit.status = order.status;
                await event.manager.save(AuditLog, audit);
            }
        }
        if (event.metadata.target === Invoice && event.entity) {

            const invoice = event.entity as Invoice;
            let order = invoice.order;
            let store = order?.store;
            if (!order || !store) {
                const loadedInvoice = await event.manager.findOne(Invoice, {
                    where: { id: invoice.id },
                    relations: ['order', 'order.store'],
                });
                if (!loadedInvoice || !loadedInvoice.order || !loadedInvoice.order.store) return;
                order = loadedInvoice.order;
                store = loadedInvoice.order.store;
            }
            const audit = new AuditLog();
            audit.type = 'invoice';
            audit.invoice = invoice;
            audit.order = order;
            audit.store = store;
            audit.status = invoice.status;
            await event.manager.save(AuditLog, audit);

        }
    }
}