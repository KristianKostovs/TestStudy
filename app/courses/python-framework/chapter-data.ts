export type PythonCourseChapter = {
  id: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  levelIds: number[];
};

export const pythonCourseChapters: PythonCourseChapter[] = [
  {
    id: 1,
    title: "第一章 · 筑基",
    shortTitle: "筑基",
    subtitle: "从第 8 块的三步库存流程出发，检查报告、验证超扣异常，再把三条用例分开跑。试一次只重跑失败项。",
    levelIds: [1, 2, 3],
  },
  {
    id: 2,
    title: "第二章 · 入阵",
    shortTitle: "入阵",
    subtitle: "对照库存报告里的字段，用 fixture 让每条用例都从 10 开始，再检查 YAML 中的库存操作是否合法。",
    levelIds: [4, 5, 6],
  },
  {
    id: 3,
    title: "第三章 · 破阵",
    shortTitle: "破阵",
    subtitle: "把扣库存组装成接口请求，模拟成功、服务故障和业务拒绝。没有数据库也能测选品规则。",
    levelIds: [7, 8, 9],
  },
  {
    id: 4,
    title: "终章 · 出师",
    shortTitle: "出师",
    subtitle: "把清空库存和服务故障放进同一轮回归。核对每次恢复后的库存，并生成两份执行记录和一份测试报告。",
    levelIds: [10],
  },
];

export function getPythonCourseChapter(chapterId: number) {
  return pythonCourseChapters.find((chapter) => chapter.id === chapterId);
}

export function getChapterForLevel(levelId: number) {
  return pythonCourseChapters.find((chapter) => chapter.levelIds.includes(levelId));
}
