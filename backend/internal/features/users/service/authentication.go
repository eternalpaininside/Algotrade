package usersservice

import (
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/eternalpaininside/Algotrade.git/backend/internal/core/domain"
	coreerrors "github.com/eternalpaininside/Algotrade.git/backend/internal/core/errors"
	"golang.org/x/crypto/argon2"
)

var ErrInvalidCredentials = errors.New("invalid credentials")

const SessionLifetime = 8 * time.Hour

type AccountReader interface {
	GetUserByEmail(
		ctx context.Context,
		email string,
	) (domain.User, error)
}

type Authentication struct {
	accounts AccountReader
	mutex    sync.Mutex
	sessions map[string]session
}

type session struct {
	user      domain.User
	expiresAt time.Time
}

func NewAuthentication(accounts AccountReader) *Authentication {
	return &Authentication{
		accounts: accounts,
		sessions: make(map[string]session),
	}
}

func (a *Authentication) Login(
	ctx context.Context,
	email, password string,
) (string, domain.User, error) {
	user, err := a.accounts.GetUserByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, coreerrors.ErrNotFound) {
			checkPassword(password, "")

			return "", domain.User{}, ErrInvalidCredentials
		}

		return "", domain.User{}, err
	}

	if !checkPassword(
		password,
		user.PassHash,
	) {
		return "", domain.User{}, ErrInvalidCredentials
	}

	var key [32]byte
	if _, err := rand.Read(
		key[:],
	); err != nil {
		return "", domain.User{}, err
	}

	token := base64.RawURLEncoding.EncodeToString(key[:])
	user.PassHash = ""
	now := time.Now()

	a.mutex.Lock()
	defer a.mutex.Unlock()

	for key, entry := range a.sessions {
		if !now.Before(entry.expiresAt) {
			delete(a.sessions, key)
		}
	}

	a.sessions[token] = session{
		user:      user,
		expiresAt: now.Add(SessionLifetime),
	}
	return token, user, nil
}

func (a *Authentication) Current(token string) (domain.User, bool) {
	a.mutex.Lock()
	defer a.mutex.Unlock()

	entry, ok := a.sessions[token]
	if !ok ||
		!time.Now().Before(entry.expiresAt) {
		delete(a.sessions, token)
		return domain.User{}, false
	}

	return entry.user, true
}

func (a *Authentication) Logout(token string) {
	a.mutex.Lock()
	defer a.mutex.Unlock()

	delete(a.sessions, token)
}

func checkPassword(password, record string) bool {
	salt, expected, ok := parsePassword(record)

	actual := argon2.IDKey(
		[]byte(password),
		salt,
		domain.PassTime,
		domain.PassMemory,
		domain.PassThreads,
		domain.PassKeySize,
	)

	return subtle.ConstantTimeCompare(actual, expected) == 1 && ok
}

func parsePassword(record string) (salt, expected []byte, ok bool) {
	salt = make([]byte, domain.PassSaltSize)
	expected = make([]byte, domain.PassKeySize)

	parts := strings.Split(
		record, "$")
	version := fmt.Sprintf(
		"v=%d",
		argon2.Version,
	)
	parameters := fmt.Sprintf(
		"m=%d,t=%d,p=%d",
		domain.PassMemory,
		domain.PassTime,
		domain.PassThreads,
	)

	if len(parts) != 6 ||
		parts[0] != "" ||
		parts[1] != "argon2id" ||
		parts[2] != version ||
		parts[3] != parameters {
		return salt, expected, false
	}

	decodedSalt, err := base64.RawStdEncoding.DecodeString(
		parts[4],
	)
	if err != nil ||
		len(decodedSalt) != domain.PassSaltSize {
		return salt, expected, false
	}

	decodedHash, err := base64.RawStdEncoding.DecodeString(
		parts[5],
	)
	if err != nil ||
		len(decodedHash) != domain.PassKeySize {
		return salt, expected, false
	}

	return decodedSalt, decodedHash, true
}
