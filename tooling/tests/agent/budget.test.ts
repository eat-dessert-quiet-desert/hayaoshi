/**
 * 毎ターン（または触るたび）載る指示の字数の上限。上限は「棚卸しせよ」の合図（overBudgetMessage）。
 */
import { describe, expect, it } from 'vite-plus/test';
import { FRAMEWORK_SKILLS, frontmatter, overBudgetMessage, ownSkillNames, read, ruleFiles } from './helpers.ts';

const LIMITS = {
    /** 毎ターン載る。 */
    claudeMd: 3200,
    /** 触ったパスに当たると載る。 */
    rule: 1200,
    /** skill 1本の description。全 skill ぶんが毎ターン載る。 */
    description: 120,
    /** 全 skill の description の合計。 */
    descriptions: 600,
    /** 雛形が同梱した skill の description の合計（英語。版上げで変わるので別枠で増えすぎだけを見る）。 */
    frameworkDescriptions: 2200,
    /** skill の本文（使うときだけ載る）。 */
    skillBody: 3000,
};

const chars = (s: string) => Array.from(s).length;

function within(what: string, text: string, limit: number) {
    const n = chars(text);
    expect(n <= limit, overBudgetMessage(what, n, limit)).toBe(true);
}

const skills = ownSkillNames();
const frameworkSkills = Object.keys(FRAMEWORK_SKILLS);
const rules = ruleFiles();

describe('字数の上限', () => {
    it('CLAUDE.md', () => within('CLAUDE.md', read('CLAUDE.md'), LIMITS.claudeMd));

    it.each(rules)('.claude/rules/%s', (f) => within(`.claude/rules/${f}`, read(`.claude/rules/${f}`), LIMITS.rule));

    it.each(skills)('skill %s', (name) => {
        const { fields, body } = frontmatter(read(`.claude/skills/${name}/SKILL.md`));
        within(`skill ${name} の description`, fields['description'] ?? '', LIMITS.description);
        within(`skill ${name} の本文`, body, LIMITS.skillBody);
    });

    it('全 skill の description の合計', () => {
        const all = skills
            .map((name) => frontmatter(read(`.claude/skills/${name}/SKILL.md`)).fields['description'] ?? '')
            .join('');
        within('全 skill の description の合計', all, LIMITS.descriptions);
    });

    it('雛形が同梱した skill の description の合計', () => {
        const all = frameworkSkills
            .map((name) => frontmatter(read(`.claude/skills/${name}/SKILL.md`)).fields['description'] ?? '')
            .join('');
        within('雛形が同梱した skill の description の合計', all, LIMITS.frameworkDescriptions);
    });
});
