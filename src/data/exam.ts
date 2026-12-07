import type { Scenario } from './scenarios';

const PASSAGE =
  'Many students believe that the biggest challenge of university life is not the coursework itself, but learning how to manage their own time. In high school, almost every hour of the day was planned for them. At university, however, they suddenly have large blocks of free time and very few people telling them what to do with it. Those who plan ahead tend to feel calmer and do better in exams, while those who leave everything until the last week often find themselves exhausted and disappointed.';

/**
 * CET-SET4 口语考试流程模拟。
 * exam: true 时练习页不显示参考表达 / 逐轮提示，全部答完才出成绩单。
 */
export const EXAM_SCENARIO: Scenario = {
  id: 'cet4-mock',
  title: '四级口语模拟考',
  titleEn: 'CET-SET4 Mock Test',
  category: 'exam',
  level: 'B1',
  minutes: 6,
  cover: 'hero',
  intro:
    '按四级口语考试的真实流程走一遍：自我介绍 → 短文朗读 → 简短回答 → 个人陈述 → 追问。考试中不给提示、不显示分数，五部分全部答完才出成绩单。',
  persona: '考官 · CET-SET4 模拟',
  goals: [
    '在规定时间内说完，不半途停住',
    '朗读时把句子读完整，不要逐词蹦',
    '陈述观点时给出理由和例子',
  ],
  exam: true,
  turns: [
    {
      id: 'cet4-mock-1',
      npcEn: 'Good morning. Could you briefly introduce yourself — your name, your major, and one thing you enjoy doing outside class?',
      npcZh: '早上好。请简单介绍一下自己：姓名、专业，以及课外你喜欢做的一件事。',
      task: 'reply',
      hints: ['My name is', 'I major in', 'outside class I'],
      keywords: ['name', 'major', 'enjoy', 'like'],
      modelEn: 'Good morning. My name is Li Wei, and I major in computer science. Outside class I enjoy playing badminton with my roommates.',
      modelZh: '早上好。我叫李维，专业是计算机科学。课外我喜欢和室友打羽毛球。',
      tipZh: '开场别只说名字：姓名 + 专业 + 一个爱好，三句话把 20 秒填满。',
    },
    {
      id: 'cet4-mock-2',
      npcEn: 'Now please read the following passage aloud. You have one minute.',
      npcZh: '现在请朗读下面这段短文，时间一分钟。',
      task: 'repeat',
      targetEn: PASSAGE,
      hints: ['read at a steady pace', 'do not rush'],
      keywords: [],
      modelEn: PASSAGE,
      modelZh:
        '很多学生认为大学生活最大的挑战不是课程本身，而是学会怎么安排自己的时间。高中时，一天里几乎每个小时都被安排好了。到了大学，他们突然拥有大块空闲时间，却很少有人告诉他们该拿这些时间做什么。提前做计划的人往往更从容，考试也考得更好；而把事情全拖到最后一周的人，常常又累又失望。',
      tipZh: '朗读按意群停顿，however、while 后面稍微顿一下，别一个词一个词蹦。',
    },
    {
      id: 'cet4-mock-3',
      npcEn: 'According to the passage, why do some students feel calmer than others?',
      npcZh: '根据这段短文，为什么有些学生比别人更从容？',
      task: 'reply',
      hints: ['According to the passage', 'because they plan ahead'],
      keywords: ['plan', 'ahead', 'time', 'because'],
      modelEn: 'According to the passage, they feel calmer because they plan their time ahead instead of leaving everything until the last week.',
      modelZh: '根据短文，他们更从容是因为提前规划时间，而不是把一切拖到最后一周。',
      tipZh: '用 According to the passage 开头，明确这是「据短文」而不是你的看法。',
    },
    {
      id: 'cet4-mock-4',
      npcEn: 'Some people say university should teach practical skills rather than academic knowledge. What is your view? You have one minute.',
      npcZh: '有人说大学应该教实用技能而不是学术知识。你怎么看？一分钟陈述。',
      task: 'reply',
      hints: ['In my view', 'on the one hand', 'for example'],
      keywords: ['practical', 'academic', 'skill', 'because', 'example'],
      modelEn: 'In my view both matter, but practical skills are easier to learn on the job. What university should really teach is how to think and how to keep learning.',
      modelZh: '我认为两者都重要，但实用技能在工作中更容易学到。大学真正该教的是怎么思考、怎么持续学习。',
      tipZh: '一分钟陈述要有结构：立场 → 理由 → 例子，别只抛观点就停。',
    },
    {
      id: 'cet4-mock-5',
      npcEn: 'But many employers complain that graduates cannot even write a clear email. Does that not prove universities focus too much on theory?',
      npcZh: '但很多雇主抱怨毕业生连一封清楚的邮件都写不好。这不正说明大学太偏理论了吗？',
      task: 'reply',
      hints: ['I see your point', 'but', 'that is a separate issue'],
      keywords: ['point', 'agree', 'however', 'writing', 'practice'],
      modelEn: 'I see your point, but I would say that is a separate issue. Writing is a skill you can pick up quickly if you practise it in real tasks.',
      modelZh: '我理解你的意思，但我觉得那是另一个问题。写作是能在真实任务中很快练出来的技能。',
      tipZh: '被追问时先承认对方（I see your point），再转折，比直接反驳得分高。',
    },
  ],
};
