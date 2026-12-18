import './styles/style.css';
import { renderAuthPage } from './components/authPage.js';
import { initAuthForm } from './components/authForm.js';

const app = document.querySelector('#app');
renderAuthPage(app);
initAuthForm();