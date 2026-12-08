package models

import (
	"context"
	"errors"
	"fmt"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/model"
)

const NicknameMaxLength = 12

var ErrNicknameTaken = errors.New("nickname is taken in this room")

type Participant struct {
	ID           int64     `json:"id"`
	RoomID       int64     `json:"room_id"`
	Nickname     string    `json:"nickname"`
	AdmissionKey *string   `json:"-"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

func JoinRoom(ctx context.Context, room Room, nickname, key string) (Participant, bool, error) {
	participant := Participant{RoomID: room.ID, Nickname: nickname, AdmissionKey: &key}

	err := model.Create(ctx, &participant)
	if err == nil {
		return participant, true, nil
	}
	if !db.IsUniqueViolation(err) {
		return Participant{}, false, fmt.Errorf("join room: %w", err)
	}

	existing, err := model.Query[Participant]().WhereEq("room_id", room.ID).WhereEq("admission_key", key).First(ctx)
	if db.IsNotFound(err) {
		return Participant{}, false, ErrNicknameTaken
	}
	return existing, false, err
}

func FindParticipantInRoom(ctx context.Context, room Room, id int64) (Participant, error) {
	return model.Query[Participant]().WhereEq("room_id", room.ID).WhereEq("id", id).First(ctx)
}

func (r Room) Nicknames(ctx context.Context) ([]string, error) {
	return model.Query[Participant]().WhereEq("room_id", r.ID).OrderBy("id").Pluck[string](ctx, "nickname")
}
