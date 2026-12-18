/** Validate the fields before sending the request to the API. */
export function validateAuth({ email, password, name, confirmPassword, isRegister }) {
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Введите корректный адрес электронной почты.';
  }
  if (password.length < 8) {
    return 'Пароль должен содержать не менее 8 символов.';
  }
  if (isRegister && name.length < 2) {
    return 'Укажите имя пользователя (не менее 2 символов).';
  }
  if (isRegister && password !== confirmPassword) {
    return 'Пароли не совпадают.';
  }
  return null;
}
