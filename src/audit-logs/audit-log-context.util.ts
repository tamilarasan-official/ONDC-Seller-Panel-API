/**
 * Context utility for storing user information during entity operations
 * This allows the AuditLogSubscriber to access user information when entities are saved
 */
const entityUserContext = new WeakMap<object, number | null>();

export class AuditLogContext {
  /**
   * Set the user ID for an entity before saving
   * @param entity The entity being saved (Order or Invoice)
   * @param userId The user ID who is performing the operation, or null if not available
   */
  static setUserId(entity: any, userId: number | null | undefined): void {
    if (entity) {
      entityUserContext.set(entity, userId ?? null);
    }
  }

  /**
   * Get the user ID for an entity
   * @param entity The entity being saved
   * @returns The user ID or null if not set
   */
  static getUserId(entity: any): number | null {
    if (!entity) return null;
    return entityUserContext.get(entity) ?? null;
  }

  /**
   * Clear the user ID for an entity after use
   * @param entity The entity
   */
  static clearUserId(entity: any): void {
    if (entity) {
      entityUserContext.delete(entity);
    }
  }
}


