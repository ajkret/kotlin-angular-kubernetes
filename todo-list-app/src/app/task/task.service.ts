import {Injectable} from "@angular/core";
import {HttpClient, HttpHeaders, HttpParams} from "@angular/common/http";
import {environment} from "../../environments/environment";
import {map, Observable, throwError} from "rxjs";
import {Task} from "../models/task.model";
import {AuthService} from "../auth/auth.service";

@Injectable({providedIn: 'root'})
export class TaskService {
  constructor(private http: HttpClient, private authService: AuthService) {}

  private convertDate(dateValue: string | Date | null | undefined): Date {
    if (!dateValue) {
      return new Date();
    }
    if (dateValue instanceof Date) {
      return dateValue;
    }
    if (typeof dateValue === 'string') {
      const datePart = dateValue.split('T')[0];
      const parts = datePart.split('-');
      if (parts.length === 3) {
        const [year, month, day] = parts.map(num => parseInt(num, 10));
        // JavaScript Date months are 0-indexed (0 = Jan, 11 = Dec)
        return new Date(year, month - 1, day);
      }
      return new Date(dateValue);
    }
    return new Date();
  }

  refreshTaskListForUser(includeCompleted: boolean = false): Observable<Task[]> {
    const username = this.authService.loggedUser?.id;
    if (!username) {
      return throwError(() => new Error('User is not authenticated'));
    }

    const options = {
      headers: new HttpHeaders().set('Content-Type', 'application/json'),
      params: new HttpParams()
        .set('username', username)
        .set('completed', String(includeCompleted))
    };

    return this.http.get<Task[]>(`${environment.apiUrl}/todo`, options)
      .pipe(
        map(tasks => (tasks || []).map(task => ({
          ...task,
          dueTo: this.convertDate(task.dueTo)
        })))
      );
  }

  addNewTask(newTask: string, dueTo: string): Observable<number> {
    const userId = this.authService.userId ?? this.authService.loggedUser?.dbId;
    if (!userId) {
      return throwError(() => new Error('User identity could not be verified. Please reload or sign in again.'));
    }

    const options = {
      headers: new HttpHeaders().set('Content-Type', 'application/json')
    };

    // Format date properly (YYYY-MM-DD for LocalDate)
    const dueDate = dueTo ? new Date(dueTo) : new Date();
    const formattedDate = !isNaN(dueDate.getTime()) ? dueDate.toISOString().split('T')[0] : new Date().toISOString().split('T')[0];

    const body = {
      task: newTask.trim(),
      dueTo: formattedDate,
      completed: false,
      userId: userId
    };

    return this.http.post<number>(`${environment.apiUrl}/todo`, body, options);
  }

  deleteTask(id: number): Observable<void> {
    return this.http.delete<void>(`${environment.apiUrl}/todo/${id}`);
  }

  updateTaskCompleted(id: number, completed: boolean): Observable<Task> {
    const options = {
      headers: new HttpHeaders().set('Content-Type', 'application/json')
    };
    return this.http.patch<Task>(`${environment.apiUrl}/todo/${id}`, { completed }, options);
  }
}
