import {Component, ViewChild} from '@angular/core';
import {TaskService} from "./task.service";
import {Router} from "@angular/router";
import {TaskListComponent} from "./task-list/task-list.component";

@Component({
  selector: 'app-task',
  templateUrl: './task.component.html',
  styleUrl: './task.component.css'
})
export class TaskComponent {
  newTask = '';
  newDueTo = '';
  isUpdating = false;
  errorMessage: string | null = null;
  @ViewChild('taskListComponent') taskListComponent?: TaskListComponent;

  constructor(private taskService: TaskService, private router: Router) {}

  addTodo() {
    if (!this.newTask || !this.newTask.trim()) {
      this.errorMessage = 'Please enter a task description.';
      return;
    }

    if (!this.newDueTo) {
      this.errorMessage = 'Please select a due date.';
      return;
    }

    this.errorMessage = null;
    this.isUpdating = true;

    this.taskService.addNewTask(this.newTask, this.newDueTo).subscribe({
      next: () => {
        this.newTask = '';
        this.newDueTo = '';
        this.isUpdating = false;
        this.taskListComponent?.refreshTasks();
      },
      error: error => {
        this.isUpdating = false;
        this.errorMessage = error?.error?.message || error?.message || 'Failed to add task. Please try again.';
      }
    });
  }
}
