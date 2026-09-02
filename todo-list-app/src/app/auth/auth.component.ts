import { Component } from '@angular/core';
import { NgForm } from '@angular/forms';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-auth',
  templateUrl: './auth.component.html',
  styleUrl: './auth.component.css'
})
export class AuthComponent {
  isLoading = false;
  error: string | null = null;

  constructor(private authService: AuthService) { }

  onSubmit(authForm: NgForm) {
    if (!authForm.valid) {
      return;
    }
    const user = authForm.value.user;
    const password = authForm.value.password;

    this.isLoading = true;
    this.error = null;

    this.authService.signIn(user, password).subscribe({
      next: _data => {
        this.isLoading = false;
        this.error = null;
        authForm.reset();
      },
      error: error => {
        this.isLoading = false;
        this.error = error?.message || 'Authentication failed. Please check your username and password.';
      }
    });
  }
}
