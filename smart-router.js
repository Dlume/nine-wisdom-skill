/**
 * 智能路由评估器 v1.2 - 集成 Ralph 模式
 * 任务复杂度评估 + Ralph/九子/混合模式选择
 * 
 * 用法:
 * const router = require('./smart-router.js');
 * const routing = await router.routeTask(task);
 */

// ───────────────────────────────────────────────────────────
// 1. 评估指标
// ───────────────────────────────────────────────────────────

const evaluationMetrics = {
  steps: { light: 1, medium: [2, 3], complex: 4 },
  infoNeeded: { none: 0, single: 1, multiple: 2 },
  impact: { low: 1, medium: 2, high: 3 },
  creativity: { none: 1, some: 2, high: 3 },
  validation: { none: 1, self: 2, external: 3 }
};

// ───────────────────────────────────────────────────────────
// 2. 触发关键词配置（v1.2 新增 Ralph 模式）
// ───────────────────────────────────────────────────────────

const keywords = {
  // 轻量模式 (1-3 分)
  light: [
    '查询', '是什么', '在哪里', '什么时候', '翻译', '计算', 
    '定义', '拼写', '语法', '天气', '时间', '日期', '转换',
    '怎么样', '多少', '谁', '哪个', '怎样', '啥时候'
  ],
  
  // 中等模式 (4-6 分)
  medium: [
    '分析', '比较', '评估', '建议', '如何', '优化',
    '改进', '优缺点', '对比', '评测', '推荐', '理由',
    '为什么', '区别', '差异', '特点', '评价', '怎么'
  ],
  
  // 复杂模式 (7-10 分)
  complex: [
    '规划', '战略', '策划', '架构', '系统', '多步骤', '完整方案',
    '风险评估', '可行性分析', '商业计划', '产品发布', '长期规划',
    '设计', '方案', '计划', '工作流', '协作', '流程', '创建',
    '多角度', '全方位', '深度分析', '详细方案', '从 0 到 1'
  ],
  
  // Ralph 模式关键词（适合自主迭代修复的任务）
  ralph: [
    '修复', 'bug', '错误', '失败', '不工作', '报错', '异常',
    '调试', '排查', '定位问题', '生成', '创建', '实现',
    '编写', '开发', '重构', '优化结构', '改进', '整理',
    '性能', '加速', '提升'
  ],
  
  // 不适合 Ralph 模式的任务（需要人工判断）
  manualReview: [
    '审美', '设计', '好看', '美观', 'UI', 'UX',
    '架构', '决策', '选择', '安全', '加密', '认证',
    '模糊', '大概', '可能', '随便', '看着办'
  ]
};

// ───────────────────────────────────────────────────────────
// 3. 激活策略（v1.2 新增 Ralph 模式和混合模式）
// ───────────────────────────────────────────────────────────

const activationStrategies = {
  light: {
    scoreRange: [1, 3],
    mode: 'direct',
    description: '直接回答或单角色处理',
    maxRoles: 1,
    timeout: 5000,
    roleMapping: {
      '查询': '囚牛', '信息': '囚牛', '是什么': '囚牛',
      '润色': '负屃', '优化': '负屃', '改写': '负屃',
      '验证': '狴犴', '对不对': '狴犴', '检查': '蒲牢'
    }
  },
  
  // v1.2 新增：Ralph 模式
  ralph: {
    scoreRange: [3, 6],
    mode: 'ralph',
    description: 'Ralph 自主迭代修复（3-5 次迭代）',
    maxIterations: 5,
    timeout: 20000,
    suitableFor: ['代码修复', '功能生成', '调试', '优化'],
    notSuitableFor: ['审美相关', '架构决策', '安全敏感']
  },
  
  medium: {
    scoreRange: [4, 6],
    mode: 'collaboration',
    description: '2-3 角色协作',
    maxRoles: 3,
    timeout: 15000,
    standardTeam: [
      { role: '囚牛', task: '信息收集' },
      { role: '嘲风', task: '分析规划' },
      { role: '负屃', task: '输出优化' }
    ],
    scenarios: {
      '风险评估': ['囚牛', '睚眦', '蒲牢'],
      '方案设计': ['囚牛', '嘲风', '狴犴'],
      '内容创作': ['囚牛', '负屃', '螭吻'],
      '技术分析': ['囚牛', '睚眦', '嘲风'],
      '对比分析': ['囚牛', '睚眦', '负屃']
    }
  },
  
  // v1.2 新增：混合模式（Ralph + 九子）
  hybrid: {
    scoreRange: [6, 8],
    mode: 'hybrid',
    description: 'Ralph 迭代 + 九子角色协作',
    maxIterations: 3,
    maxRoles: 3,
    timeout: 30000,
    standardTeam: [
      { role: '囚牛', task: '信息收集' },
      { role: '睚眦', task: '挑战分析' },
      { role: '负屃', task: '输出优化' }
    ]
  },
  
  complex: {
    scoreRange: [7, 10],
    mode: 'full-nine-wisdom',
    description: '完整九子协作 + 内部辩论',
    maxRoles: 9,
    timeout: 30000,
    enableDebate: true,
    enableParallel: true,
    fullTeam: [
      { role: '囚牛', task: '调研' },
      { role: '睚眦', task: '挑战' },
      { role: '嘲风', task: '战略' },
      { role: '蒲牢', task: '预警' },
      { role: '狻猊', task: '执行' },
      { role: '霸下', task: '归档' },
      { role: '狴犴', task: '验证' },
      { role: '负屃', task: '润色' },
      { role: '螭吻', task: '交付' }
    ]
  }
};

// ───────────────────────────────────────────────────────────
// 4. Ralph 模式评估
// ───────────────────────────────────────────────────────────

/**
 * 评估任务是否适合 Ralph 模式
 * @param {string} task - 任务描述
 * @returns {Object} Ralph 模式评估结果
 */
function evaluateRalphMode(task) {
  const normalizedTask = task.toLowerCase();
  
  // 检查是否包含 Ralph 关键词
  let ralphScore = 0;
  for (const kw of keywords.ralph) {
    if (normalizedTask.includes(kw.toLowerCase())) {
      ralphScore++;
    }
  }
  
  // 检查是否包含不适合 Ralph 的关键词
  for (const kw of keywords.manualReview) {
    if (normalizedTask.includes(kw.toLowerCase())) {
      return {
        suitable: false,
        reason: '包含不适合 Ralph 模式的关键词',
        manualReview: true,
        keywords: [kw]
      };
    }
  }
  
  // Ralph 分数 >= 2，建议使用 Ralph 模式
  if (ralphScore >= 2) {
    return {
      suitable: true,
      confidence: 'high',
      ralphScore,
      reason: '包含多个 Ralph 模式关键词'
    };
  }
  
  // Ralph 分数 == 1，可能适合
  if (ralphScore === 1) {
    return {
      suitable: 'conditional',
      confidence: 'medium',
      ralphScore,
      reason: '包含单个 Ralph 模式关键词'
    };
  }
  
  // 不适合 Ralph 模式
  return {
    suitable: false,
    confidence: 'low',
    ralphScore,
    reason: '不包含 Ralph 模式关键词'
  };
}

// ───────────────────────────────────────────────────────────
// 5. 核心评估函数（v1.2 优化）
// ───────────────────────────────────────────────────────────

/**
 * 评估任务复杂度
 * @param {string} task - 用户任务描述
 * @returns {number} 1-10 的复杂度分数
 */
function evaluateComplexity(task) {
  let score = 0;
  const normalizedTask = task.toLowerCase();
  
  // 5.1 关键词匹配评分（优先级：轻量 > 中等 > 复杂）
  let hasLightKeyword = false;
  for (const kw of keywords.light) {
    if (normalizedTask.includes(kw.toLowerCase())) {
      hasLightKeyword = true;
      break;
    }
  }
  
  let keywordMatched = false;
  
  // 复杂关键词：每个 +4 分
  for (const kw of keywords.complex) {
    if (normalizedTask.includes(kw.toLowerCase())) {
      score += 4;
      keywordMatched = true;
      break;
    }
  }
  
  // 中等关键词：每个 +3 分
  if (!keywordMatched) {
    for (const kw of keywords.medium) {
      if (normalizedTask.includes(kw.toLowerCase())) {
        score += 3;
        keywordMatched = true;
        break;
      }
    }
  }
  
  // 如果有轻量关键词，减少 1 分（但不低于 1）
  if (hasLightKeyword && score <= 4) {
    score = Math.max(1, score - 1);
  }
  
  // 5.2 问题长度暗示复杂度
  if (task.length > 20) score += 1;
  if (task.length > 50) score += 1;
  if (task.length > 100) score += 1;
  if (task.length > 200) score += 1;
  
  // 5.3 是否包含数字列表
  if (/\d+[,.]/.test(task) || /[①②③]/.test(task)) {
    score += 1;
  }
  
  // 5.4 是否包含逻辑连接词
  const logicWords = ['如果', '假设', '考虑', '同时', '另外', '并且', '或者', '需要', '要求'];
  let logicCount = 0;
  for (const word of logicWords) {
    if (task.includes(word)) logicCount++;
  }
  if (logicCount >= 1) score += 1;
  if (logicCount >= 2) score += 1;
  
  // 5.5 是否包含问题标记
  const questionCount = (task.match(/[?？]/g) || []).length;
  if (questionCount >= 1) score += 1;
  if (questionCount >= 2) score += 1;
  if (questionCount >= 3) score += 1;
  
  // 5.6 特殊增强词
  const intensifiers = ['完整', '详细', '全面', '深度', '系统', '多角度', '全方位', '从 0 到 1'];
  for (const word of intensifiers) {
    if (task.includes(word)) {
      score += 2;
      break;
    }
  }
  
  return normalizeScore(score);
}

/**
 * 将原始分数映射到 1-10
 */
function normalizeScore(rawScore) {
  return Math.min(10, Math.max(1, rawScore));
}

// ───────────────────────────────────────────────────────────
// 6. 角色选择函数
// ───────────────────────────────────────────────────────────

/**
 * 根据复杂度和任务类型选择角色团队
 */
function selectTeam(task, mode) {
  const strategy = activationStrategies[mode];
  
  if (!strategy) {
    return [];
  }
  
  if (mode === 'light') {
    const role = matchRoleByKeyword(task, strategy.roleMapping);
    return role ? [{ role, task: '处理' }] : [];
  }
  
  if (mode === 'ralph') {
    // Ralph 模式不需要角色，直接返回空
    return [];
  }
  
  if (mode === 'medium') {
    // 检查特殊场景匹配
    for (const [scenario, roles] of Object.entries(strategy.scenarios)) {
      if (task.toLowerCase().includes(scenario.toLowerCase())) {
        return roles.map(r => ({ role: r, task: '协作' }));
      }
    }
    // 返回标准团队
    return strategy.standardTeam;
  }
  
  if (mode === 'hybrid') {
    return strategy.standardTeam;
  }
  
  // 复杂模式：返回全部 9 角色
  return strategy.fullTeam;
}

/**
 * 根据关键词匹配角色
 */
function matchRoleByKeyword(task, roleMapping) {
  for (const [keyword, role] of Object.entries(roleMapping)) {
    if (task.toLowerCase().includes(keyword.toLowerCase())) {
      return role;
    }
  }
  return null;
}

// ───────────────────────────────────────────────────────────
// 7. 主路由函数（v1.2 优化）
// ───────────────────────────────────────────────────────────

/**
 * 智能路由主函数
 * @param {string} task - 用户任务
 * @returns {Promise<Object>} 路由结果
 */
async function routeTask(task) {
  // Step 1: 评估复杂度
  const complexity = evaluateComplexity(task);
  
  // Step 2: 评估 Ralph 模式适合度
  const ralphEval = evaluateRalphMode(task);
  
  // Step 3: 确定激活模式（v1.2 新增 Ralph 和混合模式判断）
  let mode;
  let complexityLevel;
  
  // 首先判断是否适合 Ralph 模式
  if (ralphEval.suitable === true) {
    // Ralph 模式：适合修复、生成、调试等任务
    if (complexity <= 6) {
      mode = 'ralph';
      complexityLevel = 'ralph';
    } else {
      // 复杂任务 + Ralph 特征 → 混合模式
      mode = 'hybrid';
      complexityLevel = 'hybrid';
    }
  } else if (ralphEval.suitable === 'conditional') {
    // 可能适合 Ralph，根据复杂度决定
    if (complexity <= 3) {
      mode = 'light';
      complexityLevel = 'light';
    } else if (complexity <= 6) {
      mode = 'ralph';
      complexityLevel = 'ralph';
    } else {
      mode = 'hybrid';
      complexityLevel = 'hybrid';
    }
  } else {
    // 不适合 Ralph 模式，使用原有逻辑
    if (complexity <= 3) {
      mode = 'light';
      complexityLevel = 'light';
    } else if (complexity <= 6) {
      mode = 'medium';
      complexityLevel = 'medium';
    } else {
      mode = 'complex';
      complexityLevel = 'complex';
    }
  }
  
  const strategy = activationStrategies[mode];
  
  // Step 4: 选择角色团队
  const team = selectTeam(task, mode);
  
  // Step 5: 返回路由结果
  return {
    mode: strategy.mode,
    complexity,
    complexityLevel,
    activatedRoles: team.map(t => t.role),
    roleCount: team.length,
    timeout: strategy.timeout,
    description: strategy.description,
    enableDebate: strategy.enableDebate || false,
    enableParallel: strategy.enableParallel || false,
    maxIterations: strategy.maxIterations || 1,
    ralphMode: mode === 'ralph' || mode === 'hybrid',
    ralphEvaluation: ralphEval
  };
}

// ───────────────────────────────────────────────────────────
// 8. 工具函数
// ───────────────────────────────────────────────────────────

/**
 * 获取复杂度等级的文字描述
 */
function getComplexityLabel(complexity) {
  if (complexity <= 3) return '轻量 - 直接处理';
  if (complexity <= 6) return '中等 - 协作处理';
  return '复杂 - 九子框架';
}

/**
 * 格式化路由结果（用于日志/调试）
 */
function formatRoutingResult(routing) {
  const lines = [
    `【智能路由结果 v1.2】`,
    `复杂度：${routing.complexity}/10 (${routing.complexityLevel})`,
    `模式：${routing.mode}`,
    `Ralph 模式：${routing.ralphMode ? '是' : '否'}`
  ];
  
  if (routing.activatedRoles.length > 0) {
    lines.push(`激活角色：${routing.activatedRoles.join(' + ')}`);
  } else {
    lines.push('角色：无（直接回答）');
  }
  
  if (routing.maxIterations > 1) {
    lines.push(`迭代次数：${routing.maxIterations} 次`);
  }
  
  lines.push(`超时：${routing.timeout}ms`);
  lines.push(`描述：${routing.description}`);
  
  return lines.join('\n');
}

// ───────────────────────────────────────────────────────────
// 9. 导出
// ───────────────────────────────────────────────────────────

module.exports = {
  routeTask,
  evaluateComplexity,
  evaluateRalphMode,
  selectTeam,
  getComplexityLabel,
  formatRoutingResult,
  keywords,
  activationStrategies
};

// ───────────────────────────────────────────────────────────
// 10. 测试用例（可直接运行）
// ───────────────────────────────────────────────────────────

if (require.main === module) {
  const testCases = [
    // 轻量任务
    { task: '今天北京天气怎么样？', expected: 'light' },
    { task: '翻译这句话', expected: 'light' },
    
    // Ralph 模式任务
    { task: '修复这个 bug，代码报错了', expected: 'ralph' },
    { task: '生成一个用户登录功能', expected: 'ralph' },
    { task: '调试这段代码，为什么失败', expected: 'ralph' },
    
    // 中等任务
    { task: '帮我分析一下这两个方案的优缺点', expected: 'medium' },
    { task: '如何优化我的产品？', expected: 'medium' },
    
    // 混合模式任务
    { task: '修复这个复杂系统的 bug，考虑性能和安全性', expected: 'hybrid' },
    { task: '生成完整的电商平台，包括用户、订单、支付功能', expected: 'hybrid' },
    
    // 复杂任务
    { task: '我们下个月要发布新产品，帮我制定完整的发布计划', expected: 'complex' },
    { task: '帮我设计一个完整的系统架构，考虑高可用、可扩展、安全性', expected: 'complex' },
    
    // 需要人工判断的任务（应该走九子框架）
    { task: '帮我决定用什么架构，考虑安全性和未来发展', expected: 'complex' }
  ];
  
  console.log('运行智能路由测试 v1.2（集成 Ralph 模式）...\n');
  
  (async () => {
    let passed = 0;
    let failed = 0;
    
    for (const { task, expected } of testCases) {
      const result = await routeTask(task);
      const isPass = result.complexityLevel === expected;
      
      if (isPass) passed++;
      else failed++;
      
      console.log(`[${isPass ? '✓' : '✗'}] "${task.substring(0, 35)}..."`);
      console.log(`    预期：${expected}, 实际：${result.complexityLevel} (分数：${result.complexity}, 模式：${result.mode})`);
      if (result.ralphMode) {
        console.log(`    Ralph: 是，迭代：${result.maxIterations}次`);
      }
      console.log('');
    }
    
    console.log(`测试结果：${passed} 通过，${failed} 失败`);
    process.exit(failed > 0 ? 1 : 0);
  })();
}
