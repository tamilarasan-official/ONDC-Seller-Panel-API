/**
 * Context utility for storing user information during entity operations
 * This allows the AuditLogSubscriber to access user information when entities are saved
 */
const entityUserContext = new WeakMap<object, number | null>();
// Fallback map using entity type + ID as key for cases where entity reference changes
const entityIdUserContext = new Map<string, number | null>();

export class AuditLogContext {
  /**
   * Get a unique key for an entity (type + id)
   */
  private static getEntityKey(entity: any): string | null {
    if (!entity) return null;
    const entityName = entity.constructor?.name || 'Unknown';
    const entityId = entity.id;
    if (entityId === undefined || entityId === null) return null;
    return `${entityName}:${entityId}`;
  }

  /**
   * Set the user ID for an entity before saving
   * @param entity The entity being saved (Order or Invoice)
   * @param userId The user ID who is performing the operation, or null if not available
   */
  static setUserId(entity: any, userId: number | null | undefined): void {
    if (!entity) return;
    
    const userIdValue = userId ?? null;
    
    // Store by object reference (primary method)
    entityUserContext.set(entity, userIdValue);
    
    // Also store by entity ID as fallback (in case reference changes)
    const entityKey = this.getEntityKey(entity);
    if (entityKey) {
      entityIdUserContext.set(entityKey, userIdValue);
    }
  }

  /**
   * Get the user ID for an entity
   * @param entity The entity being saved
   * @returns The user ID or null if not set
   */
  static getUserId(entity: any): number | null {
    if (!entity) return null;
    
    // Try object reference first
    const userIdByRef = entityUserContext.get(entity);
    if (userIdByRef !== undefined) {
      return userIdByRef;
    }
    
    // Fallback to entity ID lookup
    const entityKey = this.getEntityKey(entity);
    if (entityKey) {
      const userIdById = entityIdUserContext.get(entityKey);
      if (userIdById !== undefined) {
        return userIdById;
      }
    }
    
    return null;
  }

  /**
   * Clear the user ID for an entity after use
   * @param entity The entity
   */
  static clearUserId(entity: any): void {
    if (!entity) return;
    
    // Clear by object reference
    entityUserContext.delete(entity);
    
    // Clear by entity ID
    const entityKey = this.getEntityKey(entity);
    if (entityKey) {
      entityIdUserContext.delete(entityKey);
    }
  }
}


