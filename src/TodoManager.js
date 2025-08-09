/**
 * Todo Manager - Task Tracking and Progress Management
 * SPARC Implementation - Task Management Component
 */

class TodoManager {
  constructor() {
    this.todos = new Map();
    this.categories = new Set();
    this.initialized = new Date().toISOString();
  }
    
  /**
     * Add new todo item
     */
  addTodo(id, content, category = 'general', priority = 'medium', dependencies = []) {
    const todo = {
      id,
      content,
      category,
      priority,
      status: 'pending',
      dependencies,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      completed_at: null,
      assigned_to: null,
      estimated_hours: null,
      actual_hours: null,
      notes: []
    };
        
    this.todos.set(id, todo);
    this.categories.add(category);
    return todo;
  }
    
  /**
     * Update todo status
     */
  updateStatus(id, status, notes = '') {
    const todo = this.todos.get(id);
    if (!todo) {return false;}
        
    todo.status = status;
    todo.updated_at = new Date().toISOString();
        
    if (status === 'completed') {
      todo.completed_at = new Date().toISOString();
    }
        
    if (notes) {
      todo.notes.push({
        content: notes,
        timestamp: new Date().toISOString()
      });
    }
        
    return true;
  }
    
  /**
     * Get todos by category
     */
  getTodosByCategory(category) {
    return Array.from(this.todos.values())
      .filter(todo => todo.category === category);
  }
    
  /**
     * Get todos by status
     */
  getTodosByStatus(status) {
    return Array.from(this.todos.values())
      .filter(todo => todo.status === status);
  }
    
  /**
     * Get progress summary
     */
  getProgressSummary() {
    const all = Array.from(this.todos.values());
    const byStatus = {
      pending: all.filter(t => t.status === 'pending').length,
      in_progress: all.filter(t => t.status === 'in_progress').length,
      completed: all.filter(t => t.status === 'completed').length,
      blocked: all.filter(t => t.status === 'blocked').length
    };
        
    const byCategory = {};
    this.categories.forEach(cat => {
      const catTodos = this.getTodosByCategory(cat);
      byCategory[cat] = {
        total: catTodos.length,
        completed: catTodos.filter(t => t.status === 'completed').length,
        percentage: Math.round((catTodos.filter(t => t.status === 'completed').length / catTodos.length) * 100)
      };
    });
        
    return {
      total: all.length,
      by_status: byStatus,
      by_category: byCategory,
      completion_percentage: Math.round((byStatus.completed / all.length) * 100)
    };
  }
    
  /**
     * Export todos for external tracking
     */
  exportTodos() {
    return {
      todos: Array.from(this.todos.values()),
      categories: Array.from(this.categories),
      summary: this.getProgressSummary(),
      exported_at: new Date().toISOString()
    };
  }
}

module.exports = TodoManager;