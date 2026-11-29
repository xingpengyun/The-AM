import type { DepartmentKey } from '@/types/domain'

/* 人员岗位名册（演示数据）：分配专员时按岗位过滤，非招商岗位不会被列出 */
export interface StaffMember {
  id: string
  name: string
  dept: DepartmentKey
  position: string
}

export const staffRoster: StaffMember[] = [
  { id: 'zs-01', name: '张岚', dept: 'zhaoshang', position: '招商专员' },
  { id: 'zs-02', name: '陈亦', dept: 'zhaoshang', position: '招商专员' },
  { id: 'zs-03', name: '李澈', dept: 'zhaoshang', position: '招商主管' },
  { id: 'zs-04', name: '周维', dept: 'zhaoshang', position: '招商经理' },
  { id: 'zs-05', name: '许宁', dept: 'zhaoshang', position: '招商专员' },
  { id: 'kf-01', name: '何谦', dept: 'kefu', position: '客服专员' },
  { id: 'qy-01', name: '罗晴', dept: 'quyu', position: '区域督导' },
  { id: 'px-01', name: '郭睿', dept: 'peixun', position: '培训讲师' }
]

/* 只返回指定部门里岗位名称包含关键字的成员 */
export function assignableStaff(dept: DepartmentKey, positionKeyword: string): StaffMember[] {
  return staffRoster.filter((s) => s.dept === dept && s.position.includes(positionKeyword))
}
