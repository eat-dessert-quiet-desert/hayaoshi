package services

import (
	"context"

	laravel "go.laravel.com"
	"go.laravel.com/config"

	"app/services/buzz"
)

type Services struct {
	Buzz *buzz.Desk
}

func New(env *config.Env, app *laravel.App) Services {
	return Services{Buzz: buzz.NewDesk()}
}

func From(ctx context.Context) *Services {
	return laravel.ServicesOf[*Services](ctx)
}
