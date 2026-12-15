/**
 * Interactive story progression & localStorage ending tracker.
 */

const STORAGE_KEY = 'lpl_unlocked_endings_v1';

export class StoryEngine {
  constructor() {
    this.story = null;
    this.currentNodeId = '';
    this.history = []; // [{ nodeId, choiceLabel }]
    this.unlocked = this._loadUnlocked();
  }

  _loadUnlocked() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  }

  _saveUnlocked() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.unlocked));
    } catch {
      // Ignore storage quota errors
    }
  }

  startStory(storyObj) {
    this.story = storyObj;
    this.currentNodeId = storyObj.startNodeId;
    this.history = [{ nodeId: this.currentNodeId, choiceLabel: null }];
    this._checkEndingUnlock();
  }

  getCurrentNode() {
    if (!this.story) return null;
    return this.story.nodes[this.currentNodeId] || null;
  }

  choose(choiceIndex) {
    const node = this.getCurrentNode();
    if (!node || !node.choices[choiceIndex]) return null;
    const choice = node.choices[choiceIndex];
    const targetNode = this.story.nodes[choice.target];
    if (!targetNode) return null;

    this.currentNodeId = targetNode.id;
    this.history.push({ nodeId: targetNode.id, choiceLabel: choice.label });
    this._checkEndingUnlock();
    return targetNode;
  }

  _checkEndingUnlock() {
    const node = this.getCurrentNode();
    if (!node || !node.isEnding || !this.story) return;

    const storyId = this.story.meta.id;
    if (!this.unlocked[storyId]) {
      this.unlocked[storyId] = [];
    }
    if (!this.unlocked[storyId].includes(node.id)) {
      this.unlocked[storyId].push(node.id);
      this._saveUnlocked();
    }
  }

  getUnlockedCount(storyId) {
    return Array.isArray(this.unlocked[storyId])
      ? this.unlocked[storyId].length
      : 0;
  }
}
