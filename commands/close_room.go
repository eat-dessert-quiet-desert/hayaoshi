package commands

import (
	"context"
	"errors"
	"flag"

	"go.laravel.com/console"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

type CloseRoom struct {
	roomID  int64
	code    string
	confirm bool
}

func (*CloseRoom) Name() string { return "room:close" }

func (*CloseRoom) Description() string { return "終了した部屋と参加者を片づける" }

func (cmd *CloseRoom) Flags(f *flag.FlagSet) {
	f.StringVar(&cmd.code, "code", "", "参加コードから対象の部屋 ID を確認する")
	f.Int64Var(&cmd.roomID, "room", 0, "対象の部屋 ID")
	f.BoolVar(&cmd.confirm, "confirm", false, "指定した部屋と参加者を削除する")
}

func (cmd *CloseRoom) Run(ctx context.Context, c *console.Console) error {
	if len(c.Args) > 0 || (cmd.code != "" && (cmd.confirm || cmd.roomID != 0)) || (cmd.code == "" && cmd.roomID < 1) {
		return errors.New("確認は --code=参加コード または --room=ID、削除は --room=ID --confirm で指定してください")
	}
	if cmd.confirm {
		n, err := db.Table("rooms").WhereEq("id", cmd.roomID).Delete(ctx)
		if err != nil {
			return err
		}
		c.Linef("部屋 %d、削除 %d 件", cmd.roomID, n)
		return nil
	}
	var room models.Room
	var err error
	if cmd.code != "" {
		room, err = models.FindRoomByJoinCode(ctx, cmd.code)
	} else {
		room, err = model.Find[models.Room](ctx, cmd.roomID)
	}
	if err != nil {
		return err
	}
	count, err := model.Query[models.Participant]().WhereEq("room_id", room.ID).Count(ctx)
	if err != nil {
		return err
	}
	c.Linef("部屋 %d、参加コード %s、参加者 %d 人", room.ID, room.JoinCode, count)
	return nil
}
