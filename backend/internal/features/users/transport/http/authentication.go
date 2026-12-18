package usershttp

import (
	"errors"
	"net/http"
	"strings"
	"time"

	corelogger "github.com/eternalpaininside/Algotrade.git/backend/internal/core/logger"
	request "github.com/eternalpaininside/Algotrade.git/backend/internal/core/transport/http/request"
	response "github.com/eternalpaininside/Algotrade.git/backend/internal/core/transport/http/response"
	server "github.com/eternalpaininside/Algotrade.git/backend/internal/core/transport/http/server"
	usersservice "github.com/eternalpaininside/Algotrade.git/backend/internal/features/users/service"
)

const sessionCookie = "algotrade_session"

type AuthHandler struct {
	auth *usersservice.Authentication
}

type LoginRequest struct {
	Email string `json:"email" validate:"required,email,max=254"`
	Pass  string `json:"pass" validate:"required,max=128"`
}

func NewAuthHandler(auth *usersservice.Authentication) *AuthHandler {
	return &AuthHandler{auth: auth}
}

func (h *AuthHandler) Routes() []server.Route {
	return []server.Route{
		{
			Method:  http.MethodPost,
			Path:    "/auth/login",
			Handler: h.login,
		},
		{
			Method:  http.MethodGet,
			Path:    "/auth/me",
			Handler: h.me,
		},
		{
			Method:  http.MethodPost,
			Path:    "/auth/logout",
			Handler: h.logout,
		},
	}
}

func (h *AuthHandler) login(w http.ResponseWriter, r *http.Request) {
	out := response.NewHTTPResponseHandler(
		corelogger.FromContext(r.Context()),
		w,
	)

	var body LoginRequest
	if err := request.DecodeAndValidateRequest(
		r, &body,
	); err != nil {
		out.ErrorResponse(
			err,
			"invalid login request",
		)
		return
	}

	token, user, err := h.auth.Login(
		r.Context(),
		strings.TrimSpace(body.Email),
		body.Pass,
	)
	if errors.Is(err, usersservice.ErrInvalidCredentials) {
		out.JSONResponse(
			map[string]string{"message": "Неверный email или пароль."},
			http.StatusUnauthorized,
		)
		return
	}
	if err != nil {
		out.ErrorResponse(
			err,
			"failed to authenticate user",
		)
		return
	}

	if previous, err := r.Cookie(
		sessionCookie,
	); err == nil {
		h.auth.Logout(previous.Value)
	}

	writeSessionCookie(
		w, r, token,
		int(usersservice.SessionLifetime/time.Second),
	)
	out.JSONResponse(
		userDTOFromDomain(user),
		http.StatusOK,
	)
}

func (h *AuthHandler) me(w http.ResponseWriter, r *http.Request) {
	out := response.NewHTTPResponseHandler(
		corelogger.FromContext(r.Context()),
		w,
	)

	cookie, err := r.Cookie(sessionCookie)
	if err == nil {
		if user, ok := h.auth.Current(cookie.Value); ok {
			out.JSONResponse(
				userDTOFromDomain(user),
				http.StatusOK,
			)
			return
		}
	}
	out.JSONResponse(
		map[string]string{"message": "Требуется вход."},
		http.StatusUnauthorized,
	)
}

func (h *AuthHandler) logout(w http.ResponseWriter, r *http.Request) {
	if cookie, err := r.Cookie(
		sessionCookie,
	); err == nil {
		h.auth.Logout(cookie.Value)
	}

	writeSessionCookie(w, r, "", -1)
	w.WriteHeader(http.StatusNoContent)
}

func writeSessionCookie(
	w http.ResponseWriter,
	r *http.Request,
	token string,
	maxAge int,
) {
	http.SetCookie(w, &http.Cookie{
		Name:     sessionCookie,
		Value:    token,
		Path:     "/api/v1/auth",
		MaxAge:   maxAge,
		HttpOnly: true,
		Secure:   r.TLS != nil,
		SameSite: http.SameSiteStrictMode,
	})
}
