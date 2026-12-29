import { Component } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss'],
})
export class LoginComponent {
  loginForm: FormGroup;

  submitted = false;
  isLoading = false;

  constructor(private fb: FormBuilder) {
    this.loginForm = this.fb.group({
      email: ['', [Validators.required, Validators.email]],

      password: ['', [Validators.required, Validators.minLength(6)]],
    });
  }

  /**
   * Email form control
   */
  get emailControl() {
    return this.loginForm.get('email');
  }

  /**
   * Password form control
   */
  get passwordControl() {
    return this.loginForm.get('password');
  }

  /**
   * Login
   */
  onLogin(): void {
    this.submitted = true;

    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isLoading = true;

    const loginRequest = {
      email: this.loginForm.value.email,
      password: this.loginForm.value.password,
    };

    console.log('Login Request:', loginRequest);

    // TODO:
    // Replace this with your actual login API call.

    setTimeout(() => {
      this.isLoading = false;

      console.log('Login successful');
    }, 1500);
  }
}
