// 首页四境：诗句、可点的字（圈点）、每个字在画里引发的动作、注释与站内链接。
// 注释都是本站自己写的话；有两种读法的，两说并存，不替读者定论。

export const SCENES = [
  {
    id: 'jiangxue', seal: '雪', title: '江雪', author: '柳宗元', dynasty: '唐', poem: '/poems/jiangxue.html',
    hour: '白昼', side: 'right',
    lines: ['千山鸟飞绝', '万径人踪灭', '孤舟蓑笠翁', '独钓寒江雪'],
    words: [
      { k: '千山', act: 'mountains', note: '数不尽的山。点一下，雾会退开一些，山才露出来。' },
      { k: '鸟飞绝', act: 'bird', note: '“绝”是一只也没有了。看那最后一只鸟，飞进雪里就不见了。' },
      { k: '孤舟', act: 'boat', note: '一只船，一个人。古诗里的孤舟，多半载着漂泊与孤独。', link: ['意象 · 孤舟', '/imagery/guzhou.html'] },
      { k: '蓑笠翁', act: 'old', note: '披着蓑衣、戴着斗笠的老渔翁。蓑衣用草或棕编成，挡雨挡雪。' },
      { k: '钓', act: 'fish', note: '他在钓什么？一说在雪里钓鱼，一说钓的就是这一江寒雪。两种读法并存。' },
      { k: '雪', act: 'snow', note: '全诗二十个字，最后一个字才落下“雪”。回头再看，山、路、舟、人，都已经落满了雪。' },
    ],
  },
  {
    id: 'saishang', seal: '烟', title: '使至塞上', author: '王维', dynasty: '唐', poem: '/poems/shizhuisai.html',
    hour: '黄昏', side: 'right',
    lines: ['征蓬出汉塞', '归雁入胡天', '大漠孤烟直', '长河落日圆'],
    words: [
      { k: '征蓬', act: 'tumble', note: '随风飞转的蓬草。诗人奉命出塞，把自己比作它：身不由己，一路被风推着走。' },
      { k: '归雁', act: 'geese', note: '春天北归的大雁。雁回北方，人却离家越来越远。', link: ['意象 · 鸿雁', '/imagery/hongyan.html'] },
      { k: '大漠', act: 'wind', note: '无边的沙漠。点一下，起风了。' },
      { k: '孤烟', act: 'smoke', note: '一说是烽火台报平安的烟，一说是大漠里直上的旋风。两说并存。', link: ['意象 · 烽火', '/imagery/fenghuo.html'] },
      { k: '长河', act: 'river', note: '多以为指黄河。大漠里只有这一条河，横在落日底下。', link: ['意象 · 黄河', '/imagery/huanghe.html'] },
      { k: '落日圆', act: 'sun', note: '一个“直”、一个“圆”，只用了两个最简单的形状，就把塞外写尽了。', link: ['意象 · 夕阳', '/imagery/xiyang.html'] },
    ],
  },
  {
    id: 'fengqiao', seal: '钟', title: '枫桥夜泊', author: '张继', dynasty: '唐', poem: '/poems/fengqiaoyebo.html',
    hour: '夜半', side: 'left',
    lines: ['月落乌啼霜满天', '江枫渔火对愁眠', '姑苏城外寒山寺', '夜半钟声到客船'],
    words: [
      { k: '月落', act: 'moon', note: '月亮快落下去了，夜已经很深。', link: ['意象 · 月', '/imagery/yue.html'] },
      { k: '乌啼', act: 'crows', note: '乌鸦在夜里叫。也有人说“乌啼”是苏州附近的山名。两说并存。' },
      { k: '霜满天', act: 'frost', note: '霜本来结在地上，诗人却说它满天——冷到空气里都是霜意。', link: ['意象 · 霜', '/imagery/shuang.html'] },
      { k: '江枫', act: 'maple', note: '一般读作江边的枫树；也有人说是江村桥与枫桥两座桥。两说并存。' },
      { k: '渔火', act: 'fire', note: '渔船上的灯火。一整夜就这几点暖光。' },
      { k: '寒山寺', act: 'temple', note: '在苏州城西，相传因唐代诗僧寒山曾住在这里而得名。' },
      { k: '钟声', act: 'bell', note: '欧阳修曾疑心半夜哪有敲钟的；后人考出唐代寺院确有夜半鸣钟。点一下，听它从寺里传到船上。' },
    ],
  },
  {
    id: 'chunjiang', seal: '月', title: '春江花月夜', author: '张若虚', dynasty: '唐', poem: '/poems/chunjianghuayue.html',
    hour: '月出', side: 'right', more: ['走完这一夜', '/chunjiang/index.html'],
    lines: ['春江潮水连海平', '海上明月共潮生', '滟滟随波千万里', '何处春江无月明'],
    words: [
      { k: '潮水', act: 'tide', note: '春潮涨起来，江面与海面连成一片，分不清哪里是江、哪里是海。' },
      { k: '明月', act: 'moon', note: '月亮和潮水一起从海上“生”出来。用“生”字，月就像是活的。', link: ['意象 · 月', '/imagery/yue.html'] },
      { k: '滟滟', act: 'glitter', note: '读 yàn yàn，水波荡漾、闪着光的样子。月光碎在浪上，一路铺到眼前。' },
      { k: '春江', act: 'petals', note: '春天的江。岸上的花还开着，风一吹就落到水里。' },
    ],
  },
];

// 按此刻的时辰选一境：白天看雪，黄昏看塞上，入夜看春江月出，夜半听枫桥钟声。
export function sceneForHour(h) {
  if (h >= 5 && h < 16) return 'jiangxue';
  if (h >= 16 && h < 19) return 'saishang';
  if (h >= 19) return 'chunjiang';
  return 'fengqiao';
}
