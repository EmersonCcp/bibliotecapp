import { Component, OnInit } from '@angular/core';
import { FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AlertService } from 'src/shared/services/alert.service';
import { AuthService } from 'src/shared/services/auth.service';
import { ThemeService } from 'src/shared/services/theme.service';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css'],
})
export class LoginComponent implements OnInit {
  form: FormGroup;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private alertService: AlertService,
    private router: Router,
    public readonly themeService: ThemeService
  ) {
    this.form = this.fb.group({
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required]],
    });
  }

  ngOnInit() {
    // this.authService.signOut();
  }

  toggleTheme(): void {
    this.themeService.toggle();
  }

  onSubmit() {
    this.alertService.loader();
    const { email, password } = this.form.value;
    this.authService.login(email, password).subscribe({
      next: () => {
        this.alertService.successOrError('Sesión Iniciada!', '', 'success');
        this.router.navigate(['/books']);
      },
      error: (error) => {
        this.alertService.successOrError(
          'Ocurrió un error!',
          error?.error?.error?.message ?? 'Verifique sus credenciales',
          'error'
        );
      },
    });
  }
}
