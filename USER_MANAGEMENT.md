# User Management System Documentation

## 📋 Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Database Schema](#database-schema)
- [Security Features](#security-features)
- [API Endpoints](#api-endpoints)
- [User Creation Flows](#user-creation-flows)
- [Account Deletion Workflow](#account-deletion-workflow)
- [Data Validation](#data-validation)
- [Usage Examples](#usage-examples)
- [Security Best Practices](#security-best-practices)
- [Troubleshooting](#troubleshooting)

## 🏗️ Overview

The User Management system is a comprehensive, secure, and GDPR-compliant solution built with NestJS. It provides user registration, authentication, profile management, and account deletion capabilities with enterprise-grade security features.

### Key Features

- ✅ **Secure Password Management**: Auto-generated strong passwords with validation
- ✅ **JWT Authentication**: Token-based authentication with role-based access control
- ✅ **GDPR Compliance**: Complete account deletion workflow with admin approval
- ✅ **Multi-tenant Support**: Organization-based user filtering
- ✅ **OTP Verification**: Phone number verification for self-registration
- ✅ **Soft Deletion**: Data anonymization with audit trails

## 🏛️ Architecture

### File Structure

```
src/users/
├── entities/
│   ├── user.entity.ts                    # Main user entity
│   ├── user-store.entity.ts              # User-Store relationship
│   └── account-deletion-request.entity.ts # Account deletion workflow
├── dto/
│   ├── create-user.dto.ts                # User creation & password change DTOs
│   ├── update-user.dto.ts                # User update DTO
│   └── account-deletion-request.dto.ts   # Deletion request DTOs
├── users.controller.ts                   # REST API endpoints
├── users.service.ts                      # Business logic
└── users.module.ts                       # Module configuration
```

### Dependencies

- **TypeORM**: Database ORM with entity relationships
- **bcrypt**: Password hashing and verification
- **JWT**: Authentication and authorization
- **class-validator**: Input validation and sanitization
- **NestJS Guards**: Route protection and role-based access

## 🗄️ Database Schema

### Core Entities

#### User Entity

```typescript
@Entity()
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 255, nullable: false })
  name: string;

  @Column({ type: 'varchar', length: 255, nullable: false })
  email: string;

  @Column({ type: 'text', nullable: false })
  password: string; // Hashed with bcrypt

  @Column({ type: 'varchar', length: 10, nullable: true })
  phone_number: string;

  @Column({ type: 'varchar', length: 50, default: 'pending' })
  status: string;

  @Column({ type: 'timestamp', nullable: true })
  last_login_at: Date;

  @Column({ type: 'text', nullable: true })
  reset_token: string;

  @Column({ type: 'int', nullable: true })
  max_attempt: number;

  @Column({ type: 'boolean', nullable: false, default: false })
  gst: boolean;

  @Column({ type: 'varchar', nullable: true, length: 255 })
  gst_no?: string;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;

  // Relationships
  @ManyToMany(() => Role, (role) => role.users)
  @JoinTable({ name: 'user_roles' })
  roles: Role[];

  @OneToMany(() => UserStore, (userStore) => userStore.user, { cascade: true })
  stores: UserStore[];

  @OneToMany(() => AccountDeletionRequest, (request) => request.user)
  deletionRequests: AccountDeletionRequest[];
}
```

#### UserStore Entity (Many-to-Many Relationship)

```typescript
@Entity()
export class UserStore {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => User, (user) => user.stores, { onDelete: 'CASCADE' })
  user: User;

  @ManyToOne(() => Store, { onDelete: 'CASCADE' })
  store: Store;
}
```

#### AccountDeletionRequest Entity

```typescript
@Entity('account_deletion_requests')
export class AccountDeletionRequest {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'varchar', length: 500, nullable: true })
  reason: string;

  @Column({
    type: 'enum',
    enum: DeletionRequestStatus,
    default: DeletionRequestStatus.PENDING,
  })
  status: DeletionRequestStatus;

  @Column({
    type: 'enum',
    enum: DeletionRequestSource,
    default: DeletionRequestSource.WEB,
  })
  source: DeletionRequestSource;

  @Column({ type: 'varchar', length: 45, nullable: true })
  ip_address: string;

  @Column({ type: 'text', nullable: true })
  user_agent: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by' })
  reviewed_by: User;

  @Column({ type: 'text', nullable: true })
  admin_notes?: string;

  @Column({ type: 'timestamp', nullable: true })
  reviewed_at: Date;

  @Column({ type: 'timestamp', nullable: true })
  completed_at: Date;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;
}
```

### Database Relationships

- **User ↔ Role**: Many-to-Many (via `user_roles` table)
- **User ↔ Store**: Many-to-Many (via `UserStore` entity)
- **User → AccountDeletionRequest**: One-to-Many

## 🔐 Security Features

### Password Security

#### Auto-Generated Secure Passwords

The system generates cryptographically secure passwords meeting strict requirements:

```typescript
// Password Requirements
- Length: 6-20 characters (default: 6 for first-time creation)
- Uppercase: At least 1 letter (A-Z)
- Numbers: At least 1 digit (0-9)
- Special Characters: At least 1 from (@$!%*?&#)
- Character Set: Only uppercase letters, numbers, and special chars

// Example Generated Passwords
"K7@3!M", "2B$X9&", "F5*T1@", "9P#2Q$", "X1&7E!", "A5@9T*"
```

#### Password Validation Method

```typescript
verifyPasswordStrength(password: string): { isValid: boolean; message?: string } {
  // Validates all security requirements
  // Returns detailed error messages for invalid passwords
}
```

#### Password Hashing

- **Algorithm**: bcrypt with 10 salt rounds
- **Security**: Industry-standard hashing with salt
- **Verification**: Secure comparison using bcrypt.compare()

### Authentication & Authorization

#### JWT Protection

All sensitive endpoints are protected with JWT authentication:

```typescript
@UseGuards(JwtAuthGuard)
@Get('profile')
getProfile(@Req() req) {
  // Protected endpoint
}
```

#### Role-Based Access Control

```typescript
// Admin-only operations
if (!this.isAdmin(currentUser.roles)) {
  return new ResponseDto(false, 'Unauthorized', 403);
}

// Self-operation validation
if (currentUser.id !== userId && !this.isAdmin(currentUser.roles)) {
  return new ResponseDto(false, 'Unauthorized to perform this action', 403);
}
```

### Input Validation

#### Comprehensive Validation Rules

```typescript
export class CreateUserDto {
  @IsString()
  @IsNotEmpty()
  email: string;

  @IsString()
  @IsNotEmpty()
  @IsPhoneNumber('IN')
  phone_number: string;

  @IsString()
  @IsOptional()
  @Length(4, 4)
  otp: string;

  @IsArray()
  @Type(() => Number)
  stores: number[];
}
```

#### Phone Number Validation

```typescript
export class WebDeletionRequestDto {
  @IsEmail({}, { message: 'Please provide a valid email address' })
  email: string;

  @IsString({ message: 'Please provide a valid phone number' })
  phone_number: string;

  @IsString({ message: 'Please provide a reason for account deletion' })
  reason: string;
}
```

## 🌐 API Endpoints

### User Management Endpoints

#### Create User (Admin)

```http
POST /users
Content-Type: application/json

{
  "name": "John Doe",
  "email": "john@example.com",
  "phone_number": "+919876543210",
  "role": 1,
  "stores": [1, 2]
}
```

**Response:**
```json
{
  "success": true,
  "message": "User created successfully",
  "statusCode": 201
}
```

#### User Self-Registration

```http
POST /users/user-register
Content-Type: application/json

{
  "name": "Jane Doe",
  "email": "jane@example.com",
  "phone_number": "+919876543210",
  "otp": "1234",
  "role": 2
}
```

#### List Users (Admin)

```http
GET /users?page=1&limit=10
Authorization: Bearer <jwt_token>
X-Org-Code: ORG001
```

#### Get User Details

```http
GET /users/123
Authorization: Bearer <jwt_token>
X-Org-Code: ORG001
```

#### Update User (Admin)

```http
PATCH /users/123
Authorization: Bearer <jwt_token>
X-Org-Code: ORG001
Content-Type: application/json

{
  "name": "John Doe Updated",
  "email": "john.updated@example.com",
  "role": 2,
  "stores": [1, 2, 3]
}
```

**Note:** Password updates are blocked in this endpoint for security.

### Authentication & Profile Endpoints

#### Get Profile

```http
GET /users/auth/profile
Authorization: Bearer <jwt_token>
X-Org-Code: ORG001
```

#### Update Profile

```http
PATCH /users/auth/profile-update
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "name": "Updated Name",
  "email": "newemail@example.com"
}
```

**Note:** Password updates are blocked in this endpoint for security.

#### Change Password

```http
POST /users/auth/change-password
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "old_password": "OldPass1@",
  "new_password": "NewPass1@",
  "confirm_password": "NewPass1@"
}
```

### Account Deletion Endpoints

#### Request Account Deletion (Web)

```http
POST /users/request-account-deletion
Content-Type: application/json

{
  "email": "user@example.com",
  "phone_number": "9876543210",
  "reason": "No longer need the service"
}
```

#### List Deletion Requests (Admin)

```http
GET /users/deletion-requests?page=1&limit=10&status=pending
Authorization: Bearer <jwt_token>
```

#### Review Deletion Request (Admin)

```http
PATCH /users/deletion-requests/123/review
Authorization: Bearer <jwt_token>
Content-Type: application/json

{
  "status": "approved",
  "admin_notes": "Request approved after verification"
}
```

#### Delete Account

```http
DELETE /users/account/123/delete
Authorization: Bearer <jwt_token>
```

## 🔄 User Creation Flows

### 1. Admin User Creation

```mermaid
graph TD
    A[Admin creates user] --> B[Generate secure password]
    B --> C[Hash password with bcrypt]
    C --> D[Save user to database]
    D --> E[Assign roles and stores]
    E --> F[Send welcome email with password]
    F --> G[Return success response]
```

### 2. Self Registration Flow

```mermaid
graph TD
    A[User submits registration] --> B[Verify OTP]
    B -->|Valid OTP| C[Hash provided password]
    B -->|Invalid OTP| D[Return error]
    C --> E[Save user to database]
    E --> F[Assign default role]
    F --> G[Return success response]
```

## 🗑️ Account Deletion Workflow

### Google Play Store Compliant Process

```mermaid
graph TD
    A[User requests deletion] --> B[Validate email + phone]
    B --> C[Create deletion request]
    C --> D[Admin reviews request]
    D -->|Approved| E[Soft delete account]
    D -->|Rejected| F[Reject with reason]
    E --> G[Anonymize user data]
    G --> H[Update related records]
    H --> I[Mark as completed]
    F --> J[Notify user of rejection]
    I --> K[Notify user of completion]
```

### Deletion Request States

- **PENDING**: Initial state, waiting for admin review
- **APPROVED**: Admin approved the deletion request
- **REJECTED**: Admin rejected the deletion request
- **COMPLETED**: Account has been successfully deleted

### Data Anonymization

When an account is deleted, the following data is anonymized:

```typescript
// Soft deletion with data anonymization
await manager.update(User, user.id, {
  status: 'deleted',
  email: `deleted_${user.id}_${Date.now()}@deleted.local`,
  name: `Deleted User ${user.id}`,
  phone_number: `deleted_${user.id}`,
  password: 'deleted',
  gst_no: user.gst_no ? `deleted_${user.id}` : null,
  last_login_at: null,
  reset_token: null,
});
```

## 📊 Data Validation

### Input Validation Rules

| Field | Validation Rules | Error Messages |
|-------|------------------|----------------|
| **Email** | Required, valid email format | "Please provide a valid email address" |
| **Phone** | Required, 10 digits, numeric only | "Phone number must contain only 10 digits" |
| **Password** | 6-20 chars, 1 uppercase, 1 number, 1 special char | Detailed validation messages |
| **OTP** | 4 digits exactly | "OTP must be exactly 4 digits" |
| **Name** | Optional, string | Basic string validation |
| **Reason** | Required for deletion requests | "Please provide a reason for account deletion" |

### Business Rules

- **Phone Verification**: Required for self-registration via OTP
- **Organization Access**: Users can only access resources within their organization
- **Role Permissions**: Admin users can manage other users
- **Password Security**: Strong passwords enforced across all endpoints
- **Audit Trail**: All sensitive operations are logged

## 💡 Usage Examples

### Creating a User (Admin)

```typescript
const createUserDto = {
  name: "John Doe",
  email: "john@example.com",
  phone_number: "+919876543210",
  role: 1,
  stores: [1, 2]
};

const result = await usersService.create(createUserDto);
// User created with auto-generated password: "K7@3!M"
```

### User Self-Registration

```typescript
const registrationDto = {
  name: "Jane Doe",
  email: "jane@example.com",
  phone_number: "+919876543210",
  otp: "1234", // Verified OTP
  role: 2
};

const result = await usersService.createUser(registrationDto);
```

### Changing Password

```typescript
const changePasswordDto = {
  old_password: "OldPass1@",
  new_password: "NewPass1@",
  confirm_password: "NewPass1@"
};

const result = await usersService.changePassword(user, changePasswordDto);
```

### Requesting Account Deletion

```typescript
const deletionRequest = {
  email: "user@example.com",
  phone_number: "9876543210",
  reason: "No longer need the service"
};

const result = await usersService.requestAccountDeletionWeb(deletionRequest, req);
```

## 🛡️ Security Best Practices

### Password Management

1. **Never store plain text passwords** - Always use bcrypt hashing
2. **Use strong password requirements** - Enforce complexity rules
3. **Separate password endpoints** - Don't allow password updates in profile endpoints
4. **Require old password** - Verify current password before allowing changes
5. **Auto-generate secure passwords** - For admin-created users

### Authentication & Authorization

1. **JWT Protection** - Protect all sensitive endpoints
2. **Role-Based Access** - Implement proper role checking
3. **Self-Operation Validation** - Users can only modify their own data (unless admin)
4. **Organization Isolation** - Filter data by organization code

### Input Validation

1. **Validate all inputs** - Use class-validator decorators
2. **Sanitize data** - Prevent injection attacks
3. **Phone number validation** - Ensure proper format
4. **Email validation** - Verify email format
5. **Business rule validation** - Enforce application-specific rules

### Data Privacy

1. **Soft deletion** - Don't permanently delete user data
2. **Data anonymization** - Replace sensitive data with anonymized versions
3. **Audit trails** - Log all sensitive operations
4. **GDPR compliance** - Provide complete account deletion workflow

## 🔧 Troubleshooting

### Common Issues

#### Password Validation Errors

**Problem**: Password doesn't meet requirements
```
{
  "success": false,
  "message": "Password must contain at least one uppercase letter (A-Z)",
  "statusCode": 400
}
```

**Solution**: Ensure password meets all requirements:
- 6-20 characters
- At least 1 uppercase letter (A-Z)
- At least 1 number (0-9)
- At least 1 special character (@$!%*?&#)

#### Unauthorized Access

**Problem**: User trying to access another user's data
```
{
  "success": false,
  "message": "Unauthorized to perform this action",
  "statusCode": 403
}
```

**Solution**: Ensure user has proper permissions or is accessing their own data.

#### Phone Number Validation

**Problem**: Invalid phone number format
```
{
  "success": false,
  "message": "Please provide a valid phone number",
  "statusCode": 400
}
```

**Solution**: Use proper Indian phone number format: `+919876543210` or `9876543210`.

#### OTP Verification Failed

**Problem**: Invalid OTP for registration
```
{
  "success": false,
  "message": "OTP verification failed",
  "statusCode": 400
}
```

**Solution**: Ensure OTP is correct and hasn't expired.

### Debug Mode

Enable debug logging by setting the appropriate log level in your environment configuration.

### Database Issues

If you encounter database-related issues:

1. Check database connection
2. Verify entity relationships
3. Ensure migrations are up to date
4. Check for constraint violations

## 📝 API Response Format

All API responses follow a consistent format:

```typescript
interface ResponseDto<T = any> {
  success: boolean;
  message: string;
  statusCode: number;
  data?: T;
}
```

### Success Response Example

```json
{
  "success": true,
  "message": "User created successfully",
  "statusCode": 201,
  "data": {
    "id": 123,
    "name": "John Doe",
    "email": "john@example.com"
  }
}
```

### Error Response Example

```json
{
  "success": false,
  "message": "Password must contain at least one uppercase letter (A-Z)",
  "statusCode": 400
}
```

## 🚀 Getting Started

### Prerequisites

- Node.js 16+
- PostgreSQL database
- Redis (for OTP storage)

### Installation

1. Install dependencies:
```bash
npm install
```

2. Configure environment variables:
```env
DATABASE_URL=postgresql://username:password@localhost:5432/database
JWT_SECRET=your-jwt-secret
FRONTEND_URL=http://localhost:3000
```

3. Run database migrations:
```bash
npm run migration:run
```

4. Start the application:
```bash
npm run start:dev
```

### Testing

Run the test suite:
```bash
npm run test
```

## 📚 Additional Resources

- [NestJS Documentation](https://docs.nestjs.com/)
- [TypeORM Documentation](https://typeorm.io/)
- [JWT Best Practices](https://tools.ietf.org/html/rfc7519)
- [GDPR Compliance Guide](https://gdpr.eu/)

---

**Last Updated**: December 2024  
**Version**: 1.0.0  
**Maintainer**: Development Team
