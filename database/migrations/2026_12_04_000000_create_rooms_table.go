package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createRoomsTable(ctx context.Context) error {
	return schema.Create(ctx, "rooms", func(table *schema.Blueprint) {
		table.ID()
		table.String("join_code").Length(6).Unique()
		table.String("host_token_hash").Length(64).Unique()
		table.Timestamps()
	})
}
