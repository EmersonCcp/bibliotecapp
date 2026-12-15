import { Component, OnInit } from '@angular/core';
import { initFlowbite } from 'flowbite';
import { ThemeService } from 'src/shared/services/theme.service';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
})
export class AppComponent implements OnInit {
  title = 'bibliotecapp';

  constructor(private readonly themeService: ThemeService) {
    this.themeService.init();
  }

  ngOnInit(): void {
    initFlowbite();
  }
}
