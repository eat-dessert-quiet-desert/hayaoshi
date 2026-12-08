package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addBuzzStateToRoomsTable(ctx context.Context) error {
	return schema.Alter(ctx, "rooms", func(table *schema.Blueprint) {
		table.Integer("question_no").Default(1)
		table.ForeignID("winner_id").Nullable().References("participants").NullOnDelete()
	})
}
