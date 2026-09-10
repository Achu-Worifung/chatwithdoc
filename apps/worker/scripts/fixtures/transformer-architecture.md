# The Transformer: A Sequence Model Built Entirely on Attention

## Overview

The Transformer is a neural network architecture for sequence transduction tasks such as machine translation. Unlike earlier dominant models, it uses neither recurrence nor convolution. It relies solely on attention mechanisms to draw global dependencies between input and output. Because it avoids sequential recurrence, the Transformer allows far more computation to be parallelised during training, and it reaches higher translation quality after markedly less training time. The architecture was introduced by researchers at Google Brain and Google Research in 2017 and has since become the foundation of most modern language models.

## Motivation and background

Recurrent neural networks, long short-term memory networks, and gated recurrent networks were long the state of the art for language modelling and machine translation. Recurrent models generate a sequence of hidden states as a function of the previous hidden state and the input for the current position. This inherently sequential computation prevents parallelisation within a training example, which becomes a serious constraint at longer sequence lengths because memory limits batching across examples. Attention mechanisms had already become an essential part of sequence modelling because they allow modelling of dependencies without regard to their distance in the input or output sequences. In most prior work, however, attention was used together with a recurrent network rather than in place of it. The Transformer removes the recurrence entirely and keeps only the attention.

Prior attempts to reduce sequential computation, such as the Extended Neural GPU, ByteNet, and ConvS2S, all use convolutional neural networks as their basic building block and compute hidden representations in parallel for all input and output positions. In those models the number of operations required to relate signals from two arbitrary positions grows with the distance between positions, linearly for ConvS2S and logarithmically for ByteNet. This makes it harder to learn dependencies between distant positions. In the Transformer the number of operations to relate any two positions is reduced to a constant, at the cost of reduced effective resolution due to averaging attention-weighted positions, an effect counteracted with multi-head attention.

## Model architecture

The Transformer follows an encoder-decoder structure. The encoder maps an input sequence of symbol representations to a sequence of continuous representations. The decoder then generates an output sequence one symbol at a time, consuming the previously generated symbols as additional input when producing the next. The model is auto-regressive at inference time.

### Encoder

The encoder is a stack of six identical layers. Each layer has two sub-layers: a multi-head self-attention mechanism, and a position-wise fully connected feed-forward network. A residual connection is applied around each of the two sub-layers, followed by layer normalisation. That is, the output of each sub-layer is LayerNorm of x plus Sublayer of x. All sub-layers and the embedding layers produce outputs of dimension 512, referred to as the model dimension or d_model.

### Decoder

The decoder is also a stack of six identical layers. In addition to the two sub-layers found in each encoder layer, the decoder inserts a third sub-layer that performs multi-head attention over the output of the encoder stack. As in the encoder, residual connections surround each sub-layer, each followed by layer normalisation. The self-attention sub-layer in the decoder is masked so that predictions for position i can depend only on known outputs at positions less than i. This masking, combined with offsetting the output embeddings by one position, ensures the model is auto-regressive and cannot look at future tokens during training.

## Attention

An attention function maps a query and a set of key-value pairs to an output, where the query, keys, values, and output are all vectors. The output is a weighted sum of the values, where the weight assigned to each value is computed by a compatibility function of the query with the corresponding key.

### Scaled dot-product attention

The particular attention used is called scaled dot-product attention. The input consists of queries and keys of dimension d_k and values of dimension d_v. The dot products of the query with all keys are computed, each divided by the square root of d_k, and a softmax function is applied to obtain the weights on the values. In practice the attention function is computed on a set of queries simultaneously, packed together into a matrix Q, with the keys and values also packed into matrices K and V. The output matrix is softmax of Q times K transpose divided by the square root of d_k, all multiplied by V.

The two most commonly used attention functions are additive attention and dot-product attention. Dot-product attention is identical to the algorithm here except for the scaling factor. Additive attention computes the compatibility function using a feed-forward network with a single hidden layer. While the two are similar in theoretical complexity, dot-product attention is much faster and more space-efficient in practice because it can be implemented using highly optimised matrix multiplication code. For small values of d_k the two mechanisms perform similarly, but for larger values of d_k additive attention outperforms dot-product attention without scaling. The scaling factor of one over the square root of d_k counteracts the tendency of dot products to grow large in magnitude for large d_k, which would push the softmax function into regions where it has extremely small gradients.

### Multi-head attention

Rather than performing a single attention function with model-dimension keys, values and queries, it is beneficial to linearly project the queries, keys and values h times with different learned linear projections to d_k, d_k and d_v dimensions respectively. Attention is performed in parallel on each of these projected versions, yielding d_v-dimensional output vectors that are concatenated and once again projected, resulting in the final values. Multi-head attention allows the model to jointly attend to information from different representation subspaces at different positions. With a single attention head, averaging inhibits this. The base model uses h equal to eight parallel attention heads. For each head the key and value dimension is d_k equal to d_v equal to 64, computed as d_model divided by h. Because the dimension of each head is reduced, the total computational cost is similar to that of single-head attention with full dimensionality.

### Applications of attention in the model

The Transformer uses multi-head attention in three different ways. In encoder-decoder attention layers, the queries come from the previous decoder layer, and the keys and values come from the output of the encoder, letting every position in the decoder attend over all positions in the input sequence. This mimics the typical encoder-decoder attention mechanisms in sequence-to-sequence models. The encoder contains self-attention layers where the keys, values and queries all come from the output of the previous encoder layer; each position in the encoder can attend to all positions in the previous layer of the encoder. The decoder similarly has self-attention layers that allow each position in the decoder to attend to all positions in the decoder up to and including that position, with leftward information flow prevented by masking out (setting to negative infinity) all values in the input of the softmax that correspond to illegal connections.

## Position-wise feed-forward networks

Each layer in the encoder and decoder contains a fully connected feed-forward network applied to each position separately and identically. It consists of two linear transformations with a ReLU activation in between. While the linear transformations are the same across different positions, they use different parameters from layer to layer. The dimensionality of input and output is d_model equal to 512, and the inner layer has dimensionality d_ff equal to 2048.

## Embeddings and softmax

Similarly to other sequence transduction models, learned embeddings convert input tokens and output tokens to vectors of dimension d_model. A learned linear transformation and a softmax function convert the decoder output to predicted next-token probabilities. In this model the same weight matrix is shared between the two embedding layers and the pre-softmax linear transformation. In the embedding layers those weights are multiplied by the square root of d_model.

## Positional encoding

Because the model contains no recurrence and no convolution, it has no inherent notion of token order. To let the model make use of the order of the sequence, information about the absolute position of each token is injected by adding positional encodings to the input embeddings at the bottoms of the encoder and decoder stacks. The positional encodings have the same dimension d_model as the embeddings so that the two can be summed. The chosen positional encodings use sine and cosine functions of different frequencies: PE at position pos and dimension 2i is the sine of pos divided by 10000 to the power 2i over d_model, and the odd dimensions use cosine. The wavelengths form a geometric progression from 2 pi to 10000 times 2 pi. This function was chosen because it was hypothesised that it would allow the model to easily learn to attend by relative positions, since for any fixed offset k, the encoding at position pos plus k can be represented as a linear function of the encoding at position pos. Learned positional embeddings were also tried and produced nearly identical results; the sinusoidal version was chosen because it may allow the model to extrapolate to sequence lengths longer than the ones encountered during training.

## Why self-attention

Self-attention layers are compared with recurrent and convolutional layers on three desiderata. The first is the total computational complexity per layer. The second is the amount of computation that can be parallelised, measured by the minimum number of sequential operations required. The third is the path length between long-range dependencies in the network; learning long-range dependencies is a key challenge in many sequence transduction tasks, and one key factor affecting the ability to learn them is the length of the paths forward and backward signals have to traverse in the network. The shorter these paths between any combination of positions in the input and output sequences, the easier it is to learn long-range dependencies.

A self-attention layer connects all positions with a constant number of sequentially executed operations, whereas a recurrent layer requires a number of sequential operations proportional to the sequence length n. In terms of computational complexity, self-attention layers are faster than recurrent layers when the sequence length n is smaller than the representation dimensionality d, which is most often the case with sentence representations used by state-of-the-art models in machine translation. To improve computational performance for tasks involving very long sequences, self-attention could be restricted to considering only a neighbourhood of size r in the input sequence centred around the respective output position, which would increase the maximum path length to n divided by r. A single convolutional layer with kernel width k less than n does not connect all pairs of input and output positions, requiring a stack of convolutional layers.

As a side benefit, self-attention could yield more interpretable models. Individual attention heads clearly learn to perform different tasks, and many appear to exhibit behaviour related to the syntactic and semantic structure of the sentences.

## Training

### Training data and batching

The models were trained on the standard WMT 2014 English-to-German dataset, consisting of about 4.5 million sentence pairs, encoded using byte-pair encoding with a shared source-target vocabulary of about 37000 tokens. For English-to-French the larger WMT 2014 dataset of 36 million sentences was used, with tokens split into a 32000 word-piece vocabulary. Sentence pairs were batched together by approximate sequence length. Each training batch contained a set of sentence pairs containing approximately 25000 source tokens and 25000 target tokens.

### Hardware and schedule

The models were trained on one machine with eight NVIDIA P100 GPUs. For the base models, each training step took about 0.4 seconds, and the base models were trained for a total of 100000 steps or 12 hours. The big models stepped in about 1.0 second each and were trained for 300000 steps, which took about 3.5 days.

### Optimiser

Training used the Adam optimiser with beta_1 equal to 0.9, beta_2 equal to 0.98 and epsilon equal to ten to the power negative nine. The learning rate was varied over the course of training according to a formula: it is proportional to the inverse square root of the model dimension, times the minimum of the inverse square root of the step number and the step number times the inverse of warmup_steps to the power 1.5. This corresponds to increasing the learning rate linearly for the first warmup_steps training steps and decreasing it thereafter proportionally to the inverse square root of the step number. The number of warmup steps used was 4000.

### Regularisation

Three types of regularisation were used during training. Residual dropout is applied to the output of each sub-layer before it is added to the sub-layer input and normalised. In addition, dropout is applied to the sums of the embeddings and the positional encodings in both the encoder and decoder stacks. For the base model a dropout rate P_drop of 0.1 is used. Label smoothing of value epsilon_ls equal to 0.1 was also employed. This hurts perplexity, because the model learns to be more unsure, but it improves accuracy and BLEU score.

## Results

### Machine translation

On the WMT 2014 English-to-German translation task, the big Transformer model outperforms the best previously reported models, including ensembles, by more than 2.0 BLEU, establishing a new state-of-the-art BLEU score of 28.4. The configuration of this model is listed in the bottom line of the model variations table. Training took about 3.5 days on eight P100 GPUs. Even the base model surpasses all previously published models and ensembles, at a fraction of the training cost of any of the competitive models. On the WMT 2014 English-to-French task, the big model reaches a BLEU score of 41.8, outperforming all previously published single models at less than one quarter of the training cost of the previous state-of-the-art model. For the base models a single model obtained by averaging the last five checkpoints, written at ten-minute intervals, was used. For the big models the last twenty checkpoints were averaged. Beam search was used with a beam size of four and a length penalty alpha of 0.6. The maximum output length during inference was set to input length plus 50, terminating early when possible.

### Model variations

To evaluate the importance of different components, the base model was varied in different ways. Varying the number of attention heads and the attention key and value dimensions while keeping the amount of computation constant showed that single-head attention is 0.9 BLEU worse than the best setting, and quality also drops off with too many heads. Reducing the attention key size d_k hurts model quality, suggesting that determining compatibility is not easy and that a more sophisticated compatibility function than dot product may be beneficial. Bigger models are better, and dropout is very helpful in avoiding over-fitting. Replacing the sinusoidal positional encoding with learned positional embeddings produced nearly identical results.

### English constituency parsing

To evaluate whether the Transformer generalises to other tasks, experiments on English constituency parsing were performed. This task presents specific challenges: the output is subject to strong structural constraints and is significantly longer than the input. A four-layer Transformer with d_model equal to 1024 was trained on the Wall Street Journal portion of the Penn Treebank, about 40000 training sentences, and separately in a semi-supervised setting using the larger high-confidence and BerkleyParser corpora with about 17 million sentences. Despite the lack of task-specific tuning, the model performs surprisingly well, yielding better results than all previously reported models with the exception of the recurrent neural network grammar. In contrast to sequence-to-sequence models, the Transformer outperforms the BerkeleyParser even when training only on the WSJ 40000-sentence training set.
