'use strict';
// カード上部の枠・絵から採った基準色。accentは白文字と並べて使う明るい版。
window.POSTER_THEMES = {
 red:{name:'赤',card:'地震',cardId:'earthquake',base:'#dd2629',accent:'#ff9991',dark:'#35100f',representative:8,meaning:'人が一番集まる所＝揺れたとき一番困る所',places:'食堂のまわり'},
 purple:{name:'紫',card:'公害',cardId:'pollution',base:'#9b2bbc',accent:'#dca5fa',dark:'#281033',representative:5,meaning:'人がつくる災害',places:'教室の近く・ロッカー'},
 blue:{name:'青',card:'新潟',cardId:'niigata',base:'#0b90fc',accent:'#83ccff',dark:'#08273f',representative:14,meaning:'地域・外の人に見せる',places:'掲示板・ラウンジ・講堂'},
 green:{name:'緑',card:'耐震補強',cardId:'quake_wall',base:'#93e661',accent:'#c0e78b',dark:'#1b2e0d',representative:1,meaning:'つくる・設計する',places:'製図室・イノベーションハブ・スタジオ'},
 yellow:{name:'黄',card:'避難訓練',cardId:'drill',base:'#d59f1e',accent:'#e6bd67',dark:'#352a08',representative:15,meaning:'動く・逃げる道筋',places:'階段・通路・エレベーター・体育館'}
};
