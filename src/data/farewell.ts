export const farewellRoutes = [
  {
    id: 'gesture', title: '把不舍放进一个动作', word: '留',
    poemId: 'songyuaner', quote: '劝君更尽一杯酒，西出阳关无故人。',
    author: '王维', poemTitle: '送元二使安西',
    reading: '这一句写劝酒的动作。可以借鉴把心意落在一件小事上的方法，不必照搬酒与阳关。',
    prompt: '回想分别前的一个动作：递东西、挥手、走慢一步。先写这个动作，不急着说“不舍”。',
    caution: '若你更想祝愿对方，可以在后一句转向前路；只写挽留，可能盖住祝福。',
    imagery: ['liu', 'jiu'],
  },
  {
    id: 'landscape', title: '让眼前的景物替你说', word: '望',
    poemId: 'huanghelou', quote: '孤帆远影碧空尽，唯见长江天际流。',
    author: '李白', poemTitle: '黄鹤楼送孟浩然之广陵',
    reading: '从帆影渐远写到江水仍流，可以借鉴视线变化的写法。你的现场也许是一条路或车窗。',
    prompt: '写一个正在远去的东西，再写一个留在眼前的东西。用你实际见过的景物。',
    caution: '别为了古意添加现场没有的孤舟或落雁。景物要与自己的经历连得上。',
    imagery: ['fan', 'liu'],
  },
  {
    id: 'distance', title: '从远行写到仍然相知', word: '寄',
    poemId: 'songshaoshu-wai', quote: '海内存知己，天涯若比邻。',
    author: '王勃', poemTitle: '送杜少府之任蜀州',
    reading: '这两句把空间的遥远与友情的亲近放在一起。可借鉴这种转折，写你的牵挂或重逢之约。',
    prompt: '前一句写路途或相隔，后一句放一个仍能连接你们的细节：同看的月、约好的归期。',
    caution: '只有“前程似锦”容易变成泛泛祝词。加一个只有你们知道的细节，会更贴近这次送别。',
    imagery: ['yue', 'baiyun'],
  },
] as const;
