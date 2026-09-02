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
  errorMessage: string | null = null;

  constructor(private authService: AuthService, private taskService: TaskService) {
  }

  ngOnInit() {
    this.loadTasks();
  }

  loadTasks() {
    this.isLoading = true;
    this.errorMessage = null;

    this.taskService.refreshTaskListForUser().subscribe({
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

  toggleCompleted(index: number) {
    if (this.tasks[index]) {
      // Toggle local state
      this.tasks[index].completed = !this.tasks[index].completed;
    }
  }

  deleteTask(index: number) {
    if (index >= 0 && index < this.tasks.length) {
      this.tasks.splice(index, 1);
    }
  }

  isOverdue(dueTo: Date | string, completed: boolean): boolean {
    if (completed || !dueTo) return false;
    const dueDate = new Date(dueTo);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return dueDate < today;
  }
}
