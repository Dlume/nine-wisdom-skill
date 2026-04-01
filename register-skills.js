/**
 * Nine Wisdom - 技能注册脚本
 * 
 * 自动扫描技能目录，解析 SKILL.md 提取技能信息，
 * 生成技能注册表 skill-registry.md
 * 
 * 使用方法:
 * node register-skills.js
 */

const fs = require('fs');
const path = require('path');

const SKILLS_DIR = path.join(__dirname, '..');
const OUTPUT_FILE = path.join(__dirname, 'skill-registry.md');
const LEARNINGS_FILE = path.join(__dirname, 'memory', 'nine-wisdom-learnings.md');

// 故障转移配置
const FAILOVER_CHAINS = {
  '联网搜索': ['browser', 'web_fetch', 'deep-research', 'technology-search'],
  '文件读取': ['read', 'pdf', 'docx', 'xlsx'],
  '图像生成': ['seedream', 'seedance', 'canvas-design'],
  '代码相关': ['github', 'playwright', 'develop-web-game'],
  '内容创作': ['copywriting', 'social-content', 'ai-seo'],
  '数据分析': ['xlsx', 'chart-visualization', 'consulting-analysis'],
};

// 跳过注册的技能
const SKIP_SKILLS = ['nine-wisdom', 'skill-creator', 'skill-vetter'];

/**
 * 解析 SKILL.md 的 frontmatter 和内容
 */
function parseSkillMarkdown(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  
  // 提取基本信息
  const nameMatch = content.match(/# (.+)/);
  const descMatch = content.match(/(?:描述 |Description)[:：]\s*(.+?)(?:\n|$)/i);
  const triggerMatch = content.match(/(?:触发 |Trigger|使用 |Use)[:：]\s*(.+?)(?:\n\n|$)/is);
  
  // 提取触发关键词
  const triggers = [];
  const triggerLines = content.split('\n').filter(line => 
    line.includes('触发') || line.includes('当用户') || line.includes('Trigger')
  );
  triggerLines.slice(0, 5).forEach(line => {
    const words = line.match(/["']([^"']+)["']|`([^`]+)`|触发 [：:]\s*(\w+)/g);
    if (words) {
      words.forEach(w => {
        const clean = w.replace(/["'`]/g, '').replace(/^[：:]\s*/, '');
        if (clean.length > 1 && clean.length < 20) triggers.push(clean);
      });
    }
  });
  
  return {
    name: nameMatch ? nameMatch[1].trim() : path.basename(path.dirname(filePath)),
    description: descMatch ? descMatch[1].trim() : '暂无描述',
    triggers: triggers.slice(0, 10),
    filePath: filePath,
  };
}

/**
 * 扫描技能目录
 */
function scanSkills() {
  const skills = [];
  
  const entries = fs.readdirSync(SKILLS_DIR, { withFileTypes: true });
  
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (SKIP_SKILLS.includes(entry.name)) continue;
    if (entry.name.startsWith('.')) continue;
    
    const skillPath = path.join(SKILLS_DIR, entry.name);
    const skillFile = path.join(skillPath, 'SKILL.md');
    
    if (fs.existsSync(skillFile)) {
      try {
        const skill = parseSkillMarkdown(skillFile);
        skill.slug = entry.name;
        skills.push(skill);
      } catch (err) {
        console.error(`解析失败 ${entry.name}: ${err.message}`);
      }
    }
  }
  
  return skills;
}

/**
 * 生成技能注册表
 */
function generateRegistry(skills) {
  let md = `# Nine Wisdom 技能注册表\n\n`;
  md += `> 自动生成 - 最后更新：${new Date().toLocaleString('zh-CN')}\n\n`;
  
  md += `## 统计\n\n`;
  md += `- **技能总数**: ${skills.length}\n`;
  md += `- **分类数量**: ${Object.keys(FAILOVER_CHAINS).length}\n\n`;
  
  md += `## 技能列表\n\n`;
  md += `| 序号 | 技能名称 | Slug | 描述 | 触发关键词 |\n`;
  md += `|------|----------|------|------|------------|\n`;
  
  skills.forEach((skill, index) => {
    const desc = skill.description.length > 50 ? skill.description.slice(0, 50) + '...' : skill.description;
    const triggers = skill.triggers.slice(0, 3).join(', ');
    md += `| ${index + 1} | ${skill.name} | \`${skill.slug}\` | ${desc} | ${triggers} |\n`;
  });
  
  md += `\n## 故障转移配置\n\n`;
  
  Object.entries(FAILOVER_CHAINS).forEach(([category, chain]) => {
    md += `### ${category}\n\n`;
    md += `\`\`\`\n${chain.join(' → ')}\n\`\`\`\n\n`;
  });
  
  md += `## 触发关键词索引\n\n`;
  
  const triggerMap = {};
  skills.forEach(skill => {
    skill.triggers.forEach(trigger => {
      if (!triggerMap[trigger]) triggerMap[trigger] = [];
      triggerMap[trigger].push(skill.slug);
    });
  });
  
  Object.entries(triggerMap)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 30)
    .forEach(([trigger, slugs]) => {
      md += `- **${trigger}**: ${slugs.join(', ')}\n`;
    });
  
  return md;
}

/**
 * 主函数
 */
function main() {
  console.log('🔍 扫描技能目录...');
  const skills = scanSkills();
  console.log(`✅ 发现 ${skills.length} 个技能`);
  
  console.log('📝 生成技能注册表...');
  const registry = generateRegistry(skills);
  fs.writeFileSync(OUTPUT_FILE, registry, 'utf-8');
  console.log(`✅ 已保存到 ${OUTPUT_FILE}`);
  
  // 确保 memory 目录存在
  const memoryDir = path.join(__dirname, 'memory');
  if (!fs.existsSync(memoryDir)) {
    fs.mkdirSync(memoryDir, { recursive: true });
  }
  
  // 更新学习记录
  const learningsPath = path.join(memoryDir, 'nine-wisdom-learnings.md');
  if (!fs.existsSync(learningsPath)) {
    const initialLearnings = `# Nine Wisdom 优化记录\n\n`;
    fs.writeFileSync(learningsPath, initialLearnings, 'utf-8');
  }
  
  // 追加本次注册记录
  const timestamp = new Date().toLocaleString('zh-CN');
  const logEntry = `\n## [${timestamp}] 技能注册\n\n- 注册技能：${skills.length} 个\n- 技能列表：${skills.map(s => s.slug).join(', ')}\n\n`;
  fs.appendFileSync(learningsPath, logEntry, 'utf-8');
  
  console.log('✅ 技能注册完成！');
}

main();
