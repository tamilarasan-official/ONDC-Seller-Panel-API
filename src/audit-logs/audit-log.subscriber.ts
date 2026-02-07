import {
  EventSubscriber,
  EntitySubscriberInterface,
  InsertEvent,
  UpdateEvent,
  DataSource,
} from 'typeorm';
import { Logger } from '@nestjs/common';
import { Order } from 'src/orders/entities/order.entity';
import { Invoice } from 'src/invoices/entities/invoice.entity';
import { AuditLog } from './entities/audit-log.entity';
import { AuditLogContext } from './audit-log-context.util';
import { User } from 'src/users/entities/user.entity';

@EventSubscriber()
export class AuditLogSubscriber implements EntitySubscriberInterface<any> {
  private readonly logger = new Logger(AuditLogSubscriber.name);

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
        where: { order: { id: event.entity.id }, type: 'order' },
      });
      if (existing) {
        this.logger.debug(`[ORDER INSERT] Audit log already exists for order ${event.entity.id}, skipping`);
        return;
      }
      const order = event.entity as Order;
      this.logger.debug(`[ORDER INSERT] Order ID: ${order.id}, Status: ${order.status}`);

      const audit = new AuditLog();
      audit.type = 'order';
      audit.order = order;
      audit.store = order.store;
      audit.status = order.status;

      // Get user ID from context if available
      let userId = (order as any).__auditUserId ?? null;
      this.logger.debug(`[ORDER INSERT] User ID from __auditUserId property: ${userId}`);

      if (!userId) {
        userId = AuditLogContext.getUserId(order);
        this.logger.debug(`[ORDER INSERT] User ID from AuditLogContext: ${userId}`);
      }

      if (userId) {
        audit.updated_by = { id: userId } as User;
        this.logger.log(`[ORDER INSERT] ✓ Audit log created with updated_by: ${userId} for order ${order.id}`);
      } else {
        this.logger.warn(`[ORDER INSERT] ✗ No user ID found for order ${order.id} audit log. updated_by will be null.`);
      }

      await event.manager.save(AuditLog, audit);

      // Clear context after use
      AuditLogContext.clearUserId(order);
      if ((order as any).__auditUserId !== undefined) {
        delete (order as any).__auditUserId;
      }
    }

    if (event.metadata.target === Invoice) {
      // Get user ID from the original event.entity BEFORE any reloads
      const originalInvoice = event.entity as Invoice;
      this.logger.debug(`[INVOICE INSERT] Invoice ID: ${originalInvoice.id}, Status: ${originalInvoice.status}`);

      let userId = (originalInvoice as any).__auditUserId ?? null;
      this.logger.debug(`[INVOICE INSERT] User ID from __auditUserId property (original): ${userId}`);

      if (!userId) {
        userId = AuditLogContext.getUserId(originalInvoice);
        this.logger.debug(`[INVOICE INSERT] User ID from AuditLogContext (original): ${userId}`);
      }

      let invoice = originalInvoice;
      let order = invoice.order;
      let store = order?.store;
      if (!order || !store) {
        this.logger.debug(`[INVOICE INSERT] Order/store not loaded, reloading invoice ${invoice.id}`);
        const loadedInvoice = await event.manager.findOne(Invoice, {
          where: { id: invoice.id },
          relations: ['order', 'order.store'],
        });
        if (
          !loadedInvoice ||
          !loadedInvoice.order ||
          !loadedInvoice.order.store
        ) {
          this.logger.warn(`[INVOICE INSERT] Failed to load invoice ${invoice.id} with order/store relations`);
          return;
        }
        invoice = loadedInvoice;
        order = loadedInvoice.order;
        store = loadedInvoice.order.store;

        // If we reloaded, try to get user ID from the reloaded entity as well
        if (!userId) {
          userId = (invoice as any).__auditUserId ?? null;
          this.logger.debug(`[INVOICE INSERT] User ID from __auditUserId property (reloaded): ${userId}`);
          if (!userId) {
            userId = AuditLogContext.getUserId(invoice);
            this.logger.debug(`[INVOICE INSERT] User ID from AuditLogContext (reloaded): ${userId}`);
          }
        }
      }

      const audit = new AuditLog();
      audit.type = 'invoice';
      audit.order = order;
      audit.store = store;
      audit.status = invoice.status;
      audit.invoice = invoice;

      // Set user ID if we found it
      if (userId) {
        audit.updated_by = { id: userId } as User;
        this.logger.log(`[INVOICE INSERT] ✓ Audit log created with updated_by: ${userId} for invoice ${invoice.id}`);
      } else {
        this.logger.warn(`[INVOICE INSERT] ✗ No user ID found for invoice ${invoice.id} audit log. updated_by will be null.`);
      }

      await event.manager.save(AuditLog, audit);

      // Clear context after use (clear from both original and reloaded if different)
      AuditLogContext.clearUserId(originalInvoice);
      if (invoice !== originalInvoice) {
        AuditLogContext.clearUserId(invoice);
      }
      // Clear temporary property
      if ((originalInvoice as any).__auditUserId !== undefined) {
        delete (originalInvoice as any).__auditUserId;
      }
      if (invoice !== originalInvoice && (invoice as any).__auditUserId !== undefined) {
        delete (invoice as any).__auditUserId;
      }
    }
  }

  async afterUpdate(event: UpdateEvent<any>) {
    if (event.metadata.target === Order && event.entity) {
      const prevStatus = event.databaseEntity?.status;
      const newStatus = event.entity.status;
      if (prevStatus !== newStatus) {
        // Get user ID from the original event.entity BEFORE any reloads
        // This ensures we capture the context even if entity is reloaded
        const originalOrder = event.entity as Order;
        this.logger.debug(`[ORDER UPDATE] Order ID: ${originalOrder.id}, Status: ${prevStatus} -> ${newStatus}`);

        let userId = (originalOrder as any).__auditUserId ?? null;
        this.logger.debug(`[ORDER UPDATE] User ID from __auditUserId property: ${userId}`);

        if (!userId) {
          userId = AuditLogContext.getUserId(originalOrder);
          this.logger.debug(`[ORDER UPDATE] User ID from AuditLogContext (original): ${userId}`);
        }

        let order = originalOrder;
        let store = order.store;
        if (!store) {
          this.logger.debug(`[ORDER UPDATE] Store not loaded, reloading order ${order.id}`);
          const loadedOrder = await event.manager.findOne(Order, {
            where: { id: order.id },
            relations: ['store'],
          });
          if (!loadedOrder || !loadedOrder.store) {
            this.logger.warn(`[ORDER UPDATE] Failed to load order ${order.id} with store relation`);
            return;
          }
          order = loadedOrder;
          store = loadedOrder.store;

          // If we reloaded, try to get user ID from the reloaded entity as well
          if (!userId) {
            userId = (order as any).__auditUserId ?? null;
            this.logger.debug(`[ORDER UPDATE] User ID from __auditUserId property (reloaded): ${userId}`);
            if (!userId) {
              userId = AuditLogContext.getUserId(order);
              this.logger.debug(`[ORDER UPDATE] User ID from AuditLogContext (reloaded): ${userId}`);
            }
          }
        }

        const audit = new AuditLog();
        audit.type = 'order';
        audit.order = order;
        audit.store = store;
        audit.status = order.status;

        // Set user ID if we found it
        if (userId) {
          audit.updated_by = { id: userId } as User;
          this.logger.log(`[ORDER UPDATE] ✓ Audit log created with updated_by: ${userId} for order ${order.id}`);
        } else {
          this.logger.warn(`[ORDER UPDATE] ✗ No user ID found for order ${order.id} audit log. updated_by will be null.`);
        }

        await event.manager.save(AuditLog, audit);

        // Clear context after use (clear from both original and reloaded if different)
        AuditLogContext.clearUserId(originalOrder);
        if (order !== originalOrder) {
          AuditLogContext.clearUserId(order);
        }
        // Clear temporary property
        if ((originalOrder as any).__auditUserId !== undefined) {
          delete (originalOrder as any).__auditUserId;
        }
        if (order !== originalOrder && (order as any).__auditUserId !== undefined) {
          delete (order as any).__auditUserId;
        }
      }
    }
    if (event.metadata.target === Invoice && event.entity) {
      // Get user ID from the original event.entity BEFORE any reloads
      // This ensures we capture the context even if entity is reloaded
      const originalInvoice = event.entity as Invoice;
      this.logger.debug(`[INVOICE UPDATE] Invoice ID: ${originalInvoice.id}, Status: ${originalInvoice.status}`);

      let userId = (originalInvoice as any).__auditUserId ?? null;
      this.logger.debug(`[INVOICE UPDATE] User ID from __auditUserId property: ${userId}`);

      if (!userId) {
        userId = AuditLogContext.getUserId(originalInvoice);
        this.logger.debug(`[INVOICE UPDATE] User ID from AuditLogContext (original): ${userId}`);
      }

      let invoice = originalInvoice;
      let order = invoice.order;
      let store = order?.store;
      if (!order || !store) {
        this.logger.debug(`[INVOICE UPDATE] Order/store not loaded, reloading invoice ${invoice.id}`);
        const loadedInvoice = await event.manager.findOne(Invoice, {
          where: { id: invoice.id },
          relations: ['order', 'order.store'],
        });
        if (
          !loadedInvoice ||
          !loadedInvoice.order ||
          !loadedInvoice.order.store
        ) {
          this.logger.warn(`[INVOICE UPDATE] Failed to load invoice ${invoice.id} with order/store relations`);
          return;
        }
        invoice = loadedInvoice;
        order = loadedInvoice.order;
        store = loadedInvoice.order.store;

        // If we reloaded, try to get user ID from the reloaded entity as well
        if (!userId) {
          userId = (invoice as any).__auditUserId ?? null;
          this.logger.debug(`[INVOICE UPDATE] User ID from __auditUserId property (reloaded): ${userId}`);
          if (!userId) {
            userId = AuditLogContext.getUserId(invoice);
            this.logger.debug(`[INVOICE UPDATE] User ID from AuditLogContext (reloaded): ${userId}`);
          }
        }
      }

      const audit = new AuditLog();
      audit.type = 'invoice';
      audit.invoice = invoice;
      audit.order = order;
      audit.store = store;
      audit.status = invoice.status;

      // Set user ID if we found it
      if (userId) {
        audit.updated_by = { id: userId } as User;
        this.logger.log(`[INVOICE UPDATE] ✓ Audit log created with updated_by: ${userId} for invoice ${invoice.id}`);
      } else {
        this.logger.warn(`[INVOICE UPDATE] ✗ No user ID found for invoice ${invoice.id} audit log. updated_by will be null.`);
      }

      await event.manager.save(AuditLog, audit);

      // Clear context after use (clear from both original and reloaded if different)
      AuditLogContext.clearUserId(originalInvoice);
      if (invoice !== originalInvoice) {
        AuditLogContext.clearUserId(invoice);
      }
      // Clear temporary property
      if ((originalInvoice as any).__auditUserId !== undefined) {
        delete (originalInvoice as any).__auditUserId;
      }
      if (invoice !== originalInvoice && (invoice as any).__auditUserId !== undefined) {
        delete (invoice as any).__auditUserId;
      }
    }
  }
}
