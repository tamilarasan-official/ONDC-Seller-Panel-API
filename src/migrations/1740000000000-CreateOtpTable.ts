import { MigrationInterface, QueryRunner, Table } from 'typeorm';

export class CreateOtpTable1740000000000 implements MigrationInterface {
  name = 'CreateOtpTable1740000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(
      new Table({
        name: 'otp_verifications',
        columns: [
          {
            name: 'id',
            type: 'int',
            isPrimary: true,
            isGenerated: true,
            generationStrategy: 'increment',
          },
          {
            name: 'phone_number',
            type: 'varchar',
            length: '15',
            isNullable: false,
          },
          {
            name: 'otp',
            type: 'varchar',
            length: '4',
            isNullable: false,
          },
          {
            name: 'purpose',
            type: 'enum',
            enum: ['registration', 'login', 'password_reset'],
            default: "'registration'",
          },
          {
            name: 'is_verified',
            type: 'boolean',
            default: false,
          },
          {
            name: 'attempts',
            type: 'int',
            default: 0,
          },
          {
            name: 'max_attempts',
            type: 'int',
            default: 3,
          },
          {
            name: 'expires_at',
            type: 'timestamp',
            isNullable: false,
          },
          {
            name: 'verified_at',
            type: 'timestamp',
            isNullable: true,
          },
          {
            name: 'created_at',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
          },
          {
            name: 'updated_at',
            type: 'timestamp',
            default: 'CURRENT_TIMESTAMP',
            onUpdate: 'CURRENT_TIMESTAMP',
          },
        ],
      }),
      true,
    );

    // Add indexes for better performance
    await queryRunner.query(
      `CREATE INDEX "IDX_OTP_PHONE_PURPOSE" ON "otp_verifications" ("phone_number", "purpose")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_OTP_EXPIRES_AT" ON "otp_verifications" ("expires_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('otp_verifications');
  }
}
