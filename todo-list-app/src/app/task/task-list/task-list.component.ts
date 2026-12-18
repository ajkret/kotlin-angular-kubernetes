import {Component, OnDestroy, OnInit} from '@angular/core';
import {TaskService} from "../task.service";
import {Task} from "../../models/task.model";
import {AuthService} from "../../auth/auth.service";

@Component({
  selector: 'app-task-list',
  templateUrl: './task-list.component.html',
  styleUrl: './task-list.component.css'
})
export class TaskListComponent implements OnInit {
  tasks: Task[] = [];
  isLoading = false;
  showCompleted = false;
  errorMessage: string | null = null;

  constructor(private authService: AuthService, private taskService: TaskService) {
  }

  ngOnInit() {
    this.loadTasks();
  }

  loadTasks() {
    this.isLoading = true;
    this.errorMessage = null;

    this.taskService.refreshTaskListForUser(this.showCompleted).subscribe({
      next: (tasks) => {
        this.tasks = tasks;
        this.isLoading = false;
      },
      error: (err) => {
        this.isLoading = false;
        this.errorMessage = err?.message || 'Failed to load tasks. Please try again.';
      }
    });
  }

  refreshTasks() {
    this.loadTasks();
  }

  toggleShowCompleted() {
    this.showCompleted = !this.showCompleted;
    this.loadTasks();
  }

  toggleCompleted(index: number) {
    const task = this.tasks[index];
    if (!task) {
      return;
    }

    const previousState = task.completed;
    const nextState = !previousState;
    task.completed = nextState;

    if (task.id == null) {
      return;
    }

    this.errorMessage = null;
    this.taskService.updateTaskCompleted(task.id, nextState).subscribe({
      next: (updated) => {
        task.completed = updated.completed;
      },
      error: (err) => {
        task.completed = previousState;
        this.errorMessage = err?.error || err?.message || 'Failed to update task status. Please try again.';
      }
    });
  }

  deleteTask(index: number) {
    if (index < 0 || index >= this.tasks.length) {
      return;
    }

    const task = this.tasks[index];
    if (task.id == null) {
      this.tasks.splice(index, 1);
      return;
    }

    this.errorMessage = null;
    this.taskService.deleteTask(task.id).subscribe({
      next: () => {
        const currentIndex = this.tasks.findIndex(t => t.id === task.id);
        if (currentIndex !== -1) {
          this.tasks.splice(currentIndex, 1);
        }
      },
      error: (err) => {
        this.errorMessage = err?.error || err?.message || 'Failed to delete task. Please try again.';
      }
    });
  }

  isOverdue(dueTo: Date | string, completed: boolean): boolean {
    if (completed || !dueTo) return false;
    const dueDate = new Date(dueTo);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return dueDate < today;
  }
}
