export interface ChinaRegion {
  province: string
  cities: string[]
}

const zhCollator = new Intl.Collator('zh-Hans-CN', { sensitivity: 'base' })

/* 常见地名多音字首字母修正 */
const POLYPHONE_INITIALS: Record<string, string> = {
  重: 'C',
  长: 'C',
  厦: 'X',
  六: 'L',
  蚌: 'B',
  亳: 'B',
  漯: 'L',
  儋: 'D',
  阿: 'A',
  台: 'T',
  齐: 'Q',
  藏: 'Z',
  沈: 'S',
  宿: 'S'
}

/* GB2312 汉字拼音首字母分界字（不含 I/U/V） */
const PINYIN_BOUNDS: Array<[string, string]> = [
  ['A', '啊'],
  ['B', '芭'],
  ['C', '擦'],
  ['D', '搭'],
  ['E', '蛾'],
  ['F', '发'],
  ['G', '噶'],
  ['H', '哈'],
  ['J', '击'],
  ['K', '喀'],
  ['L', '垃'],
  ['M', '妈'],
  ['N', '拿'],
  ['O', '哦'],
  ['P', '啪'],
  ['Q', '期'],
  ['R', '然'],
  ['S', '撒'],
  ['T', '塌'],
  ['W', '挖'],
  ['X', '西'],
  ['Y', '压'],
  ['Z', '匝']
]

export function pinyinInitialOf(name: string): string {
  const ch = name.trim().charAt(0)
  if (!ch) return '#'
  if (/[A-Za-z]/.test(ch)) return ch.toUpperCase()
  if (POLYPHONE_INITIALS[ch]) return POLYPHONE_INITIALS[ch]
  for (let i = PINYIN_BOUNDS.length - 1; i >= 0; i--) {
    if (zhCollator.compare(ch, PINYIN_BOUNDS[i][1]) >= 0) {
      return PINYIN_BOUNDS[i][0]
    }
  }
  return '#'
}

export function compareByPinyin(a: string, b: string): number {
  const ia = pinyinInitialOf(a)
  const ib = pinyinInitialOf(b)
  if (ia !== ib) return ia.localeCompare(ib)
  return zhCollator.compare(a, b)
}

/* 全国 34 个省级行政区及下辖地级市 / 自治州 / 盟 / 直辖市辖区 */
const RAW_CHINA_REGIONS: ChinaRegion[] = [
  {
    province: '云南省',
    cities: [
      '昆明市', '曲靖市', '玉溪市', '保山市', '昭通市', '丽江市', '普洱市', '临沧市',
      '楚雄州', '红河州', '文山州', '西双版纳州', '大理州', '德宏州', '怒江州', '迪庆州'
    ]
  },
  {
    province: '湖北省',
    cities: [
      '武汉市', '黄石市', '十堰市', '宜昌市', '襄阳市', '鄂州市', '荆门市', '孝感市',
      '荆州市', '黄冈市', '咸宁市', '随州市', '恩施州', '仙桃市', '潜江市', '天门市', '神农架林区'
    ]
  },
  {
    province: '河南省',
    cities: [
      '郑州市', '开封市', '洛阳市', '平顶山市', '安阳市', '鹤壁市', '新乡市', '焦作市',
      '濮阳市', '许昌市', '漯河市', '三门峡市', '南阳市', '商丘市', '信阳市', '周口市',
      '驻马店市', '济源市'
    ]
  },
  {
    province: '四川省',
    cities: [
      '成都市', '自贡市', '攀枝花市', '泸州市', '德阳市', '绵阳市', '广元市', '遂宁市',
      '内江市', '乐山市', '南充市', '眉山市', '宜宾市', '广安市', '达州市', '雅安市',
      '巴中市', '资阳市', '阿坝州', '甘孜州', '凉山州'
    ]
  },
  {
    province: '广东省',
    cities: [
      '广州市', '韶关市', '深圳市', '珠海市', '汕头市', '佛山市', '江门市', '湛江市',
      '茂名市', '肇庆市', '惠州市', '梅州市', '汕尾市', '河源市', '阳江市', '清远市',
      '东莞市', '中山市', '潮州市', '揭阳市', '云浮市'
    ]
  },
  {
    province: '浙江省',
    cities: [
      '杭州市', '宁波市', '温州市', '嘉兴市', '湖州市', '绍兴市', '金华市', '衢州市',
      '舟山市', '台州市', '丽水市'
    ]
  },
  {
    province: '江苏省',
    cities: [
      '南京市', '无锡市', '徐州市', '常州市', '苏州市', '南通市', '连云港市', '淮安市',
      '盐城市', '扬州市', '镇江市', '泰州市', '宿迁市'
    ]
  },
  {
    province: '山东省',
    cities: [
      '济南市', '青岛市', '淄博市', '枣庄市', '东营市', '烟台市', '潍坊市', '济宁市',
      '泰安市', '威海市', '日照市', '临沂市', '德州市', '聊城市', '滨州市', '菏泽市'
    ]
  },
  {
    province: '河北省',
    cities: [
      '石家庄市', '唐山市', '秦皇岛市', '邯郸市', '邢台市', '保定市', '张家口市',
      '承德市', '沧州市', '廊坊市', '衡水市'
    ]
  },
  {
    province: '湖南省',
    cities: [
      '长沙市', '株洲市', '湘潭市', '衡阳市', '邵阳市', '岳阳市', '常德市', '张家界市',
      '益阳市', '郴州市', '永州市', '怀化市', '娄底市', '湘西州'
    ]
  },
  {
    province: '安徽省',
    cities: [
      '合肥市', '芜湖市', '蚌埠市', '淮南市', '马鞍山市', '淮北市', '铜陵市', '安庆市',
      '黄山市', '滁州市', '阜阳市', '宿州市', '六安市', '亳州市', '池州市', '宣城市'
    ]
  },
  {
    province: '福建省',
    cities: [
      '福州市', '厦门市', '莆田市', '三明市', '泉州市', '漳州市', '南平市', '龙岩市', '宁德市'
    ]
  },
  {
    province: '江西省',
    cities: [
      '南昌市', '景德镇市', '萍乡市', '九江市', '新余市', '鹰潭市', '赣州市', '吉安市',
      '宜春市', '抚州市', '上饶市'
    ]
  },
  {
    province: '陕西省',
    cities: [
      '西安市', '铜川市', '宝鸡市', '咸阳市', '渭南市', '延安市', '汉中市', '榆林市',
      '安康市', '商洛市'
    ]
  },
  {
    province: '贵州省',
    cities: [
      '贵阳市', '六盘水市', '遵义市', '安顺市', '毕节市', '铜仁市',
      '黔西南州', '黔东南州', '黔南州'
    ]
  },
  {
    province: '广西壮族自治区',
    cities: [
      '南宁市', '柳州市', '桂林市', '梧州市', '北海市', '防城港市', '钦州市', '贵港市',
      '玉林市', '百色市', '贺州市', '河池市', '来宾市', '崇左市'
    ]
  },
  {
    province: '山西省',
    cities: [
      '太原市', '大同市', '阳泉市', '长治市', '晋城市', '朔州市', '晋中市', '运城市',
      '忻州市', '临汾市', '吕梁市'
    ]
  },
  {
    province: '辽宁省',
    cities: [
      '沈阳市', '大连市', '鞍山市', '抚顺市', '本溪市', '丹东市', '锦州市', '营口市',
      '阜新市', '辽阳市', '盘锦市', '铁岭市', '朝阳市', '葫芦岛市'
    ]
  },
  {
    province: '吉林省',
    cities: [
      '长春市', '吉林市', '四平市', '辽源市', '通化市', '白山市', '松原市', '白城市', '延边州'
    ]
  },
  {
    province: '黑龙江省',
    cities: [
      '哈尔滨市', '齐齐哈尔市', '鸡西市', '鹤岗市', '双鸭山市', '大庆市', '伊春市',
      '佳木斯市', '七台河市', '牡丹江市', '黑河市', '绥化市', '大兴安岭地区'
    ]
  },
  {
    province: '北京市',
    cities: [
      '东城区', '西城区', '朝阳区', '丰台区', '石景山区', '海淀区', '门头沟区', '房山区',
      '通州区', '顺义区', '昌平区', '大兴区', '怀柔区', '平谷区', '密云区', '延庆区'
    ]
  },
  {
    province: '上海市',
    cities: [
      '黄浦区', '徐汇区', '长宁区', '静安区', '普陀区', '虹口区', '杨浦区', '闵行区',
      '宝山区', '嘉定区', '浦东新区', '金山区', '松江区', '青浦区', '奉贤区', '崇明区'
    ]
  },
  {
    province: '天津市',
    cities: [
      '和平区', '河东区', '河西区', '南开区', '河北区', '红桥区', '东丽区', '西青区',
      '津南区', '北辰区', '武清区', '宝坻区', '滨海新区', '宁河区', '静海区', '蓟州区'
    ]
  },
  {
    province: '重庆市',
    cities: [
      '万州区', '涪陵区', '渝中区', '大渡口区', '江北区', '沙坪坝区', '九龙坡区', '南岸区',
      '北碚区', '綦江区', '大足区', '渝北区', '巴南区', '黔江区', '长寿区', '江津区',
      '合川区', '永川区', '南川区', '璧山区', '铜梁区', '潼南区', '荣昌区', '开州区',
      '梁平区', '武隆区'
    ]
  },
  {
    province: '内蒙古自治区',
    cities: [
      '呼和浩特市', '包头市', '乌海市', '赤峰市', '通辽市', '鄂尔多斯市', '呼伦贝尔市',
      '巴彦淖尔市', '乌兰察布市', '兴安盟', '锡林郭勒盟', '阿拉善盟'
    ]
  },
  {
    province: '海南省',
    cities: [
      '海口市', '三亚市', '三沙市', '儋州市', '五指山市', '琼海市', '文昌市', '万宁市', '东方市'
    ]
  },
  {
    province: '甘肃省',
    cities: [
      '兰州市', '嘉峪关市', '金昌市', '白银市', '天水市', '武威市', '张掖市', '平凉市',
      '酒泉市', '庆阳市', '定西市', '陇南市', '临夏州', '甘南州'
    ]
  },
  {
    province: '青海省',
    cities: [
      '西宁市', '海东市', '海北州', '黄南州', '海南州', '果洛州', '玉树州', '海西州'
    ]
  },
  {
    province: '宁夏回族自治区',
    cities: ['银川市', '石嘴山市', '吴忠市', '固原市', '中卫市']
  },
  {
    province: '新疆维吾尔自治区',
    cities: [
      '乌鲁木齐市', '克拉玛依市', '吐鲁番市', '哈密市', '昌吉州', '博尔塔拉州',
      '巴音郭楞州', '阿克苏地区', '克孜勒苏州', '喀什地区', '和田地区', '伊犁州',
      '塔城地区', '阿勒泰地区'
    ]
  },
  {
    province: '西藏自治区',
    cities: ['拉萨市', '日喀则市', '昌都市', '林芝市', '山南市', '那曲市', '阿里地区']
  },
  {
    province: '台湾省',
    cities: ['台北市', '新北市', '桃园市', '台中市', '台南市', '高雄市', '基隆市', '新竹市', '嘉义市']
  },
  {
    province: '香港特别行政区',
    cities: ['中西区', '湾仔区', '东区', '南区', '油尖旺区', '深水埗区', '九龙城区', '黄大仙区', '观塘区', '沙田区']
  },
  {
    province: '澳门特别行政区',
    cities: ['花地玛堂区', '圣安多尼堂区', '大堂区', '望德堂区', '风顺堂区', '嘉模堂区', '圣方济各堂区']
  }
]

/* 省份与城市均按汉语拼音 A–Z 排序 */
export const CHINA_REGIONS: ChinaRegion[] = RAW_CHINA_REGIONS
  .map((reg) => ({
    province: reg.province,
    cities: [...reg.cities].sort(compareByPinyin)
  }))
  .sort((a, b) => compareByPinyin(a.province, b.province))

export interface ChinaGeoArea {
  key: string
  label: string
  provinces: string[]
}

/* 中国七大地理分区（省份名称与 CHINA_REGIONS 严格对齐） */
export const CHINA_GEO_AREAS: ChinaGeoArea[] = [
  {
    key: 'huadong',
    label: '华东',
    provinces: ['上海市', '江苏省', '浙江省', '安徽省', '福建省', '江西省', '山东省', '台湾省']
  },
  {
    key: 'huanan',
    label: '华南',
    provinces: ['广东省', '广西壮族自治区', '海南省', '香港特别行政区', '澳门特别行政区']
  },
  {
    key: 'huabei',
    label: '华北',
    provinces: ['北京市', '天津市', '河北省', '山西省', '内蒙古自治区']
  },
  {
    key: 'huazhong',
    label: '华中',
    provinces: ['河南省', '湖北省', '湖南省']
  },
  {
    key: 'xinan',
    label: '西南',
    provinces: ['重庆市', '四川省', '贵州省', '云南省', '西藏自治区']
  },
  {
    key: 'xibei',
    label: '西北',
    provinces: ['陕西省', '甘肃省', '青海省', '宁夏回族自治区', '新疆维吾尔自治区']
  },
  {
    key: 'dongbei',
    label: '东北',
    provinces: ['辽宁省', '吉林省', '黑龙江省']
  }
]

const PROVINCE_SUFFIX_RE = /(?:壮族自治区|回族自治区|维吾尔自治区|特别行政区|自治区|省|市)$/

export function shortProvinceName(province: string): string {
  return province.trim().replace(PROVINCE_SUFFIX_RE, '')
}

/* 将「广东」「广东省」「广西」「广西壮族自治区」等统一归一化为 CHINA_REGIONS 标准省份名 */
export function normalizeProvinceName(raw: string): string {
  const cleaned = raw.trim()
  if (!cleaned) return ''
  const exact = CHINA_REGIONS.find((r) => r.province === cleaned)
  if (exact) return exact.province
  const short = shortProvinceName(cleaned)
  const matched = CHINA_REGIONS.find(
    (r) =>
      shortProvinceName(r.province) === short ||
      r.province.startsWith(cleaned) ||
      cleaned.startsWith(shortProvinceName(r.province))
  )
  return matched ? matched.province : cleaned
}

export function geoAreaOfProvince(province: string): ChinaGeoArea | undefined {
  const normalized = normalizeProvinceName(province)
  if (!normalized) return undefined
  return CHINA_GEO_AREAS.find((area) => area.provinces.includes(normalized))
}
