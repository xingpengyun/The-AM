-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('admin', 'dept_admin', 'staff');

-- CreateEnum
CREATE TYPE "PermissionStatus" AS ENUM ('pending', 'active', 'disabled');

-- CreateEnum
CREATE TYPE "ScopeType" AS ENUM ('department', 'task', 'module');

-- CreateEnum
CREATE TYPE "StoreStatus" AS ENUM ('OPERATING', 'PREPARING', 'CLOSED');

-- CreateTable
CREATE TABLE "sys_users" (
    "id" BIGSERIAL NOT NULL,
    "username" VARCHAR(64) NOT NULL,
    "display_name" VARCHAR(64) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'staff',
    "permission_status" "PermissionStatus" NOT NULL DEFAULT 'pending',
    "phone" VARCHAR(32) NOT NULL DEFAULT '',
    "gender" VARCHAR(16),
    "primary_department" VARCHAR(32),
    "position" VARCHAR(64),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sys_users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sys_user_scopes" (
    "id" BIGSERIAL NOT NULL,
    "user_id" BIGINT NOT NULL,
    "scope_type" "ScopeType" NOT NULL,
    "scope_key" VARCHAR(64) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sys_user_scopes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sys_login_guards" (
    "username" VARCHAR(64) NOT NULL,
    "fail_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sys_login_guards_pkey" PRIMARY KEY ("username")
);

-- CreateTable
CREATE TABLE "stores" (
    "id" VARCHAR(64) NOT NULL,
    "name" VARCHAR(128) NOT NULL,
    "status" "StoreStatus" NOT NULL DEFAULT 'PREPARING',
    "province" VARCHAR(32) NOT NULL,
    "city" VARCHAR(32) NOT NULL DEFAULT '',
    "address" VARCHAR(255) NOT NULL DEFAULT '',
    "lng" DECIMAL(10,6),
    "lat" DECIMAL(10,6),
    "warehouse" VARCHAR(64) NOT NULL DEFAULT '',
    "cooperation_mode" VARCHAR(16) NOT NULL DEFAULT '',
    "city_tier" VARCHAR(16) NOT NULL DEFAULT '',
    "menu_pricing" VARCHAR(32) NOT NULL DEFAULT '',
    "marketing_activity" VARCHAR(255) NOT NULL DEFAULT '',
    "management_fee" VARCHAR(64) NOT NULL DEFAULT '',
    "opened_at" DATE,
    "franchisee_name" VARCHAR(64) NOT NULL DEFAULT '',
    "phone" VARCHAR(32) NOT NULL DEFAULT '',
    "email" VARCHAR(128),
    "sign_date" DATE,
    "coop_term" VARCHAR(32),
    "contract_amount" VARCHAR(64),
    "deposit" VARCHAR(64),
    "store_area" VARCHAR(32),
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stores_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "sys_users_username_key" ON "sys_users"("username");

-- CreateIndex
CREATE UNIQUE INDEX "sys_user_scopes_user_id_scope_type_scope_key_key" ON "sys_user_scopes"("user_id", "scope_type", "scope_key");

-- CreateIndex
CREATE INDEX "stores_status_province_idx" ON "stores"("status", "province");

-- CreateIndex
CREATE INDEX "stores_pinned_updated_at_idx" ON "stores"("pinned", "updated_at");

-- AddForeignKey
ALTER TABLE "sys_user_scopes" ADD CONSTRAINT "sys_user_scopes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "sys_users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
