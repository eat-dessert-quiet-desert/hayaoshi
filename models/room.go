package models

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"math/big"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/str"
)

const (
	hostTokenLength  = 32
	joinCodeAttempts = 10
)

var joinCodeSpace = big.NewInt(1_000_000)

type Room struct {
	ID            int64     `json:"id"`
	JoinCode      string    `json:"join_code"`
	HostTokenHash string    `json:"-"`
	QuestionNo    int64     `json:"question_no" db:",default"`
	WinnerID      *int64    `json:"winner_id"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// CreateRoom returns the host token alongside the room: only its hash is stored, so this is the one chance to read it...
func CreateRoom(ctx context.Context) (Room, string, error) {
	token := str.Random(hostTokenLength)

	for range joinCodeAttempts {
		room := Room{JoinCode: newJoinCode(), HostTokenHash: hashHostToken(token)}

		err := model.Create(ctx, &room)
		if db.IsUniqueViolation(err) {
			continue
		}
		if err != nil {
			return Room{}, "", fmt.Errorf("create room: %w", err)
		}

		return room, token, nil
	}

	return Room{}, "", fmt.Errorf("create room: no free join code after %d attempts", joinCodeAttempts)
}

func FindRoomByHostToken(ctx context.Context, token string) (Room, error) {
	return model.Query[Room]().WhereEq("host_token_hash", hashHostToken(token)).First(ctx)
}

func FindRoomByJoinCode(ctx context.Context, code string) (Room, error) {
	return model.Query[Room]().WhereEq("join_code", code).First(ctx)
}

// HostPath is the host link of the room that was created with token. The room cannot build it: only the
// token's hash is stored.
func HostPath(token string) string {
	return "/host/" + token
}

// NextQuestionPath is where the host's screen sends "next question". It hangs off the host link, so the
// join link and the join code never reach it.
func NextQuestionPath(token string) string {
	return HostPath(token) + "/questions"
}

func (r Room) JoinPath() string {
	return "/join/" + r.JoinCode
}

func (r Room) PlayPath() string {
	return "/play/" + r.JoinCode
}

func (r Room) BuzzPath() string {
	return r.PlayPath() + "/buzzes"
}

func newJoinCode() string {
	n, _ := rand.Int(rand.Reader, joinCodeSpace)

	return fmt.Sprintf("%06d", n.Int64())
}

func hashHostToken(token string) string {
	sum := sha256.Sum256([]byte(token))

	return hex.EncodeToString(sum[:])
}
