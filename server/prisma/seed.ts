import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { PrismaClient, StoreStatus } from '@prisma/client'

const prisma = new PrismaClient()

async function main() {
  const passwordHash = await bcrypt.hash('123', 10)
  const admin = await prisma.sysUser.upsert({
    where: { username: 'admin' },
    update: {
      displayName: '系统管理员',
      role: 'admin',
      permissionStatus: 'active'
    },
    create: {
      username: 'admin',
      displayName: '系统管理员',
      passwordHash,
      role: 'admin',
      permissionStatus: 'active',
      phone: '13800000001'
    }
  })

  console.log(`Seeded admin user: ${admin.username} (id=${admin.id.toString()})`)

  const storeCount = await prisma.store.count({ where: { deletedAt: null } })
  if (storeCount === 0) {
    await prisma.store.createMany({
      data: [
        {
          id: 'st-seed-kunming',
          name: '昆明南屏街旗舰店',
          status: StoreStatus.OPERATING,
          province: '云南省',
          city: '昆明市',
          address: '五华区南屏街88号一楼临街铺',
          warehouse: '昆明总仓',
          cooperationMode: '单店',
          cityTier: '二线',
          menuPricing: 'B类核心商圈价',
          marketingActivity: '开业满38减8 + 会员首杯半价',
          managementFee: '3000元/月',
          openedAt: new Date('2025-05-01'),
          franchiseeName: '林知夏',
          phone: '13888012345',
          regionalManager: '张督导',
          remark: '核心商圈标杆旗舰店',
          pinned: true,
          pinnedAt: new Date()
        },
        {
          id: 'st-seed-chengdu',
          name: '成都春熙路店',
          status: StoreStatus.OPERATING,
          province: '四川省',
          city: '成都市',
          address: '锦江区春熙路步行街南段12号',
          warehouse: '成都分仓',
          cooperationMode: '代理',
          cityTier: '新一线',
          menuPricing: 'A类一线标准价',
          marketingActivity: '抖音团购双人餐',
          managementFee: '4000元/月',
          openedAt: new Date('2025-08-18'),
          franchiseeName: '陈思远',
          phone: '13980054321',
          regionalManager: '李督导',
          remark: '高客流示范店',
          pinned: false
        },
        {
          id: 'st-seed-dali',
          name: '大理古城一店',
          status: StoreStatus.PREPARING,
          province: '云南省',
          city: '大理白族自治州',
          address: '大理古城复兴路216号',
          warehouse: '昆明总仓',
          cooperationMode: '单店',
          cityTier: '三线',
          menuPricing: 'C类区域普惠价',
          marketingActivity: '筹备预热打卡赠饮',
          managementFee: '2500元/月',
          franchiseeName: '张若晴',
          phone: '13708721122',
          regionalManager: '张督导',
          remark: '装修验收阶段，预计下月试营业',
          pinned: false
        }
      ]
    })
    console.log('Seeded 3 initial stores.')
  } else {
    console.log(`Stores table already has ${storeCount} active records, skipping store seed.`)
  }
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
