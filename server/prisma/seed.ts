import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { PrismaClient } from '@prisma/client'

const prisma = new PrismaClient()

async function main(): Promise<void> {
  /* 仅播种默认超级管理员 admin / 123，不注入任何演示业务数据 */
  const passwordHash = await bcrypt.hash('123', 10)

  const admin = await prisma.sysUser.upsert({
    where: { username: 'admin' },
    update: {
      role: 'admin',
      status: 'active',
      isRootAdmin: true,
      deletedAt: null
    },
    create: {
      username: 'admin',
      displayName: '系统管理员',
      passwordHash,
      role: 'admin',
      department: 'zhaoshang',
      status: 'active',
      isRootAdmin: true
    }
  })

  /* 确保管理员拥有全部专项模块权限 */
  const defaultModules = ['training', 'course_manage']
  for (const mod of defaultModules) {
    await prisma.sysUserScope.upsert({
      where: {
        userId_scopeType_scopeKey: {
          userId: admin.id,
          scopeType: 'module',
          scopeKey: mod
        }
      },
      update: {},
      create: {
        userId: admin.id,
        scopeType: 'module',
        scopeKey: mod
      }
    })
  }

  console.log(`[seed] Ready. Default root admin ensured: ${admin.username}`)
}

main()
  .catch((err) => {
    console.error('[seed] Failed:', err)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
