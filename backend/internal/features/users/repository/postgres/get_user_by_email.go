package userpostgres

import (
	"context"
	"errors"

	"github.com/eternalpaininside/Algotrade.git/backend/internal/core/domain"
	coreerrors "github.com/eternalpaininside/Algotrade.git/backend/internal/core/errors"
	"github.com/jackc/pgx/v5"
)

func (u *UserRepository) GetUserByEmail(
	ctx context.Context,
	email string,
) (domain.User, error) {
	ctx, cancel := context.WithTimeout(
		ctx,
		u.pool.OpTimeout(),
	)
	defer cancel()

	const query = `
	SELECT 
		user_id, 
		user_name, 
		email, 
		password, 
		created_at
	FROM algotrade.users
	WHERE email = $1;
	`

	var user UserModel
	if err := u.pool.QueryRow(
		ctx,
		query,
		email,
	).Scan(
		&user.ID,
		&user.Name,
		&user.Email,
		&user.Password,
		&user.CreatedAt,
	); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return domain.User{}, coreerrors.ErrNotFound
		}

		return domain.User{}, err
	}

	return domain.NewUser(
		user.ID,
		user.CreatedAt,
		user.Name,
		user.Email,
		user.Password,
	), nil
}
